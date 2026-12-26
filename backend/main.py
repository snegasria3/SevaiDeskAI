"""HTTP API. Stateless by design: applicant files and answers live only in the browser tab."""

import asyncio
import hashlib
import hmac
import mimetypes
import re
import secrets
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from .agent import Turn, run_turn
from .catalogue import categories, services
from .config import ROOT, Settings
from .ledger import BudgetReached, Ledger
from .official import Official
from .rules import PreparedFile, evaluate, missing_message
from .sarvam import ProviderError, Sarvam, wav_seconds
from .search import find_services, find_tool

MAX_BODY = 4_400_000  # Vercel rejects larger requests, so refuse them everywhere.
LONG_NUMBER = re.compile(r"(?:\d[\s-]?){8,}")
PAN_NUMBER = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b", re.I)
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data:; "
        "connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; "
        "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
}


def spoken(text: str, limit: int = 420) -> str:
    """Whole sentences up to a limit, because speech is charged by the letter."""
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    cut = max(text.rfind(mark, 0, limit) for mark in (". ", "? ", "! "))
    return text[: cut + 1] if cut > 60 else text[:limit].rsplit(" ", 1)[0]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchBody(Body):
    text: str = Field(min_length=1, max_length=500)


class EvaluateBody(Body):
    service_id: str = Field(max_length=60)
    answers: dict[str, bool | str] = Field(default={}, max_length=20)
    files: list[PreparedFile] = Field(default=[], max_length=40)
    done: list[str] = Field(default=[], max_length=40)
    open_conflicts: int = Field(0, ge=0, le=100)


class SpeakBody(Body):
    service_id: str = Field(max_length=60)
    answers: dict[str, bool | str] = Field(default={}, max_length=20)
    files: list[PreparedFile] = Field(default=[], max_length=40)
    done: list[str] = Field(default=[], max_length=40)
    lang: Literal["ta", "en"] = "ta"


class SayBody(Body):
    text: str = Field(min_length=1, max_length=900)
    lang: Literal["ta", "en"] = "ta"


class TokenBody(Body):
    token: str = Field(max_length=300)


def create_app(
    settings: Settings | None = None,
    sarvam: Sarvam | None = None,
    official: Official | None = None,
) -> FastAPI:
    settings = settings or Settings()
    official = official or Official(settings.live_sources)
    ledger = sarvam.ledger if sarvam else Ledger(settings)
    has_key = bool(settings.sarvam_api_key.get_secret_value().strip())
    client = sarvam or (Sarvam(settings, ledger) if has_key else None)
    code = settings.demo_access_code.get_secret_value().strip()
    signing = hashlib.sha256(
        (settings.sarvam_api_key.get_secret_value() or secrets.token_hex()).encode() + b":jobs"
    ).digest()
    slots = asyncio.Semaphore(3)
    app = FastAPI(title="SevaiDesk AI", docs_url=None, redoc_url=None, openapi_url=None)

    def on_this_computer(request: Request) -> bool:
        local = {"127.0.0.1", "::1", "localhost"}
        return (
            not settings.hosted
            and bool(request.client and request.client.host in local)
            and request.url.hostname in local
            and "x-forwarded-for" not in request.headers
        )

    def ai_mode(request: Request) -> str:
        if not client:
            return "off"
        if ledger.spent() >= ledger.budget:
            return "budget"
        if on_this_computer(request):
            return "live"
        if not code:
            return "off"
        given = request.headers.get("x-access-code", "")
        return "live" if hmac.compare_digest(given.encode(), code.encode()) else "locked"

    def live(request: Request) -> Sarvam:
        mode = ai_mode(request)
        if mode != "live" or not client:
            raise HTTPException(403, {"code": f"ai_{mode}"})
        return client

    async def call(fn, *args) -> Any:
        async with slots:
            try:
                return await asyncio.to_thread(fn, *args)
            except BudgetReached as error:
                raise HTTPException(429, {"code": "ai_budget"}) from error
            except ProviderError as error:
                raise HTTPException(502, {"code": f"provider_{error.code}"}) from error

    def sign(job: str) -> str:
        return hmac.new(signing, job.encode(), hashlib.sha256).hexdigest()

    def no_identity_numbers(text: str) -> None:
        if LONG_NUMBER.search(text) or PAN_NUMBER.search(text):
            raise HTTPException(422, {"code": "identity_number"})

    @app.middleware("http")
    async def guard(request: Request, call_next):
        api = request.url.path.startswith("/api/")
        if api and request.method not in {"GET", "HEAD"}:
            origin = urlsplit(request.headers.get("origin", "")).netloc
            host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
            if origin != host or request.headers.get("x-sevaidesk") != "1":
                return JSONResponse({"detail": {"code": "origin"}}, 403)
            try:
                length = int(request.headers.get("content-length", ""))
            except ValueError:
                return JSONResponse({"detail": {"code": "length"}}, 411)
            if length > MAX_BODY:
                return JSONResponse({"detail": {"code": "too_large"}}, 413)
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers[name] = value
        if api and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/health")
    async def health(request: Request):
        return {"ok": True, "ai": ai_mode(request), "services": len(services())}

    @app.get("/api/services")
    async def list_services():
        return {"categories": categories(), "services": [s.summary for s in services().values()]}

    @app.get("/api/services/{service_id}")
    async def get_service(service_id: str):
        service = services().get(service_id)
        if not service:
            raise HTTPException(404, {"code": "unknown_service"})
        return service

    def shared(response: Response, live: bool) -> None:
        # Official pages are the same for everyone, so the host may keep them for a while.
        seconds = 1800 if live else 60
        response.headers["Cache-Control"] = f"public, max-age=0, s-maxage={seconds}"

    @app.get("/api/official")
    async def official_list(response: Response):
        listing = await asyncio.to_thread(official.full_list)
        shared(response, listing["live"])
        return listing

    @app.get("/api/official/{service_id}")
    async def official_service(service_id: str, response: Response):
        service = services().get(service_id)
        if not service:
            raise HTTPException(404, {"code": "unknown_service"})
        found = await asyncio.to_thread(official.for_service, service)
        shared(response, found["live"])
        return found

    @app.post("/api/search")
    async def search(body: SearchBody):
        return {
            "services": [s.summary for s in find_services(body.text)],
            "tool": find_tool(body.text),
            "source": "keywords",
        }

    @app.post("/api/evaluate")
    async def evaluate_job(body: EvaluateBody):
        service = services().get(body.service_id)
        if not service:
            raise HTTPException(404, {"code": "unknown_service"})
        return evaluate(service, body.answers, body.files, body.done, body.open_conflicts)

    @app.post("/api/agent")
    async def agent(body: Turn, request: Request):
        provider = live(request)
        no_identity_numbers(body.text)
        return await call(run_turn, body, provider, official)

    @app.post("/api/transcribe")
    async def transcribe(
        request: Request, language: Literal["ta-IN", "en-IN", "unknown"] = "unknown"
    ):
        provider = live(request)
        clip = await request.body()
        try:
            wav_seconds(clip)
        except Exception as error:
            raise HTTPException(422, {"code": "audio"}) from error
        return {"text": await call(provider.transcribe, clip, language)}

    @app.post("/api/speak")
    async def speak(body: SpeakBody, request: Request):
        provider = live(request)
        if body.service_id not in services():
            raise HTTPException(404, {"code": "unknown_service"})
        service = services()[body.service_id]
        states = evaluate(service, body.answers, body.files, body.done)["requirements"]
        text = missing_message(service, states, body.lang)
        audio = await call(provider.speak, text, "ta-IN" if body.lang == "ta" else "en-IN")
        return Response(audio, media_type="audio/mpeg")

    @app.post("/api/say")
    async def say(body: SayBody, request: Request):
        """Reads an assistant reply aloud in the language of the screen."""
        provider = live(request)
        no_identity_numbers(body.text)
        audio = await call(provider.speak, spoken(body.text), f"{body.lang}-IN")
        return Response(audio, media_type="audio/mpeg")

    @app.post("/api/extract")
    async def extract(
        request: Request, consent: bool = False, language: Literal["ta-IN", "en-IN"] = "ta-IN"
    ):
        provider = live(request)
        if not consent:
            raise HTTPException(400, {"code": "consent"})
        data = await request.body()
        mime = request.headers.get("content-type", "")
        magic = {
            "application/pdf": b"%PDF-",
            "image/jpeg": b"\xff\xd8\xff",
            "image/png": b"\x89PNG",
        }
        if mime not in magic or not data.startswith(magic[mime]):
            raise HTTPException(415, {"code": "file_type"})
        # The browser sends one page at a time. Reserve more if a PDF appears to hold extra pages.
        pages = max(1, len(re.findall(rb"/Type\s*/Page[^s]", data))) if mime.endswith("pdf") else 1
        if pages > 3:
            raise HTTPException(413, {"code": "pages"})
        job = await call(provider.start_extract, data, mime, pages, language)
        return {"token": f"{job}.{sign(job)}"}

    @app.post("/api/extract/result")
    async def extract_result(body: TokenBody, request: Request):
        provider = live(request)
        job, _, signature = body.token.rpartition(".")
        if not hmac.compare_digest(signature.encode(), sign(job).encode()):
            raise HTTPException(404, {"code": "unknown_job"})
        status, fields = await call(provider.extract_result, job)
        return {"status": status, "fields": fields, "source": "sarvam"}

    @app.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
    async def missing(path: str):
        raise HTTPException(404, {"code": "not_found"})

    dist: Path = ROOT / "frontend" / "dist"
    if dist.exists() and not settings.hosted:
        mimetypes.add_type("text/javascript", ".mjs")
        mimetypes.add_type("text/javascript", ".js")
        mimetypes.add_type("font/woff2", ".woff2")
        root = dist.resolve()

        @app.get("/{path:path}")
        async def page(path: str):
            target = (root / path).resolve()
            if path and target.is_file() and target.is_relative_to(root):
                return FileResponse(target)
            if "." in path.rsplit("/", 1)[-1]:
                raise HTTPException(404)
            return FileResponse(root / "index.html")

    return app
