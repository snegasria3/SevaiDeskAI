"""HTTP API. Stateless by design: applicant files and answers live only in the browser tab."""

import asyncio
import hashlib
import hmac
import json
import mimetypes
import re
import secrets
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from .accounts import ACCESS, Accounts, account_routes
from .agent import Turn, as_lines, run_turn
from .calls import CallBody, CallProblem, Calls
from .catalogue import categories, services, states
from .config import ROOT, Settings
from .desk import DeskTurn, MatchBody, desk_turn, match_boxes
from .languages import Lang
from .ledger import BudgetReached, Ledger
from .letters import LetterBody, write_letter
from .official import Official
from .rules import PreparedFile, evaluate, missing_message
from .sarvam import ProviderError, Sarvam, wav_seconds
from .search import find_services, find_tool

MAX_BODY = 4_400_000  # Vercel rejects larger requests, so refuse them everywhere.
LONG_NUMBER = re.compile(r"(?:\d[\s-]?){8,}")
# Follows from the "key" in frontend/extension/manifest.json.
EXTENSION = "chrome-extension://dadkfbdigmbakfoohhmgobeomffncnkl"
OWN_KEY = re.compile(r"[A-Za-z0-9_-]{12,200}")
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
    # A list is read as sentences.
    text = re.sub(r"(?m)^\s*(?:[-•*]|\d+[.)])\s+", "", text)
    text = " ".join(re.sub(r"(?<![.?!:;,])\n+", ". ", text.strip()).split())
    if len(text) <= limit:
        return text
    cut = max(text.rfind(mark, 0, limit) for mark in (". ", "? ", "! ", "। "))
    return text[: cut + 1] if cut > 60 else text[:limit].rsplit(" ", 1)[0]


# Words of the counter that speech recognition tends to miss.
COUNTER_WORDS = ["SevaiDesk", "e-Sevai", "TNeGA", "patta", "chitta", "adangal", "PAN", "Aadhaar"]


def tidy_speech(clip: bytes, sarvam: Sarvam, own: str) -> str:
    try:
        return sarvam.dictate(clip, COUNTER_WORDS, own)
    except ProviderError as error:
        if error.code in {"key", "credits"}:
            raise
        # The plain listener is a different service, so it may still answer.
        return sarvam.transcribe(clip, own)


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchBody(Body):
    text: str = Field(min_length=1, max_length=500)
    state: str = Field("TN", pattern=r"^[A-Z]{2}$")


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
    lang: Lang = "ta"


class SayBody(Body):
    text: str = Field(min_length=1, max_length=900)
    lang: Lang = "ta"
    # For a message to a customer: how it should sound, where the voice can do that.
    feeling: Literal["", "warm", "happy"] = ""


class Pair(Body):
    id: str = Field(max_length=400)
    a: str = Field(min_length=1, max_length=120)
    b: str = Field(min_length=1, max_length=120)


class JudgeBody(Body):
    consent: Literal[True]
    pairs: list[Pair] = Field(min_length=1, max_length=12)


class NameBody(Body):
    consent: Literal[True]
    name: str = Field(min_length=1, max_length=120)


class NoteBody(EvaluateBody):
    language: Lang | Literal["ur"]


class TokenBody(Body):
    token: str = Field(max_length=300)


def create_app(
    settings: Settings | None = None,
    sarvam: Sarvam | None = None,
    official: Official | None = None,
    accounts: Accounts | None = None,
    calls: Calls | None = None,
) -> FastAPI:
    settings = settings or Settings()
    official = official or Official(settings.live_sources)
    accounts = accounts or Accounts(settings)
    calls = calls or Calls()
    ledger = sarvam.ledger if sarvam else Ledger(settings)
    has_key = bool(settings.sarvam_api_key.get_secret_value().strip())

    def own_key(request: Request) -> str:
        """A key the operator typed in Settings. Used for this request only, never kept."""
        key = request.headers.get("x-sarvam-key", "").strip()
        return key if OWN_KEY.fullmatch(key) else ""

    client = sarvam or Sarvam(settings, ledger)
    fallback = secrets.token_hex()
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
        if own_key(request):
            return "live"
        # The key in .env serves this computer only. Visitors always bring their own.
        if not has_key or not on_this_computer(request):
            return "off"
        return "budget" if ledger.spent() >= ledger.budget else "live"

    def live(request: Request) -> Sarvam:
        mode = ai_mode(request)
        if mode != "live":
            raise HTTPException(403, {"code": f"ai_{mode}"})
        request.state.sarvam = client.session(own_key(request))
        return request.state.sarvam

    async def call(fn, *args) -> Any:
        async with slots:
            try:
                return await asyncio.to_thread(fn, *args)
            except BudgetReached as error:
                raise HTTPException(429, {"code": "ai_budget"}) from error
            except ProviderError as error:
                raise HTTPException(502, {"code": f"provider_{error.code}"}) from error

    def sign(job: str, request: Request) -> str:
        # Tied to the key that paid, so one operator cannot read another's result.
        key = own_key(request) or settings.sarvam_api_key.get_secret_value() or fallback
        signing = hashlib.sha256(key.encode() + b":jobs").digest()
        return hmac.new(signing, job.encode(), hashlib.sha256).hexdigest()

    def no_identity_numbers(text: str) -> None:
        if LONG_NUMBER.search(text) or PAN_NUMBER.search(text):
            raise HTTPException(422, {"code": "identity_number"})

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, error: RequestValidationError):
        # The standard answer repeats what was sent, which could be a password or a name.
        fields = [".".join(map(str, e["loc"][1:])) for e in error.errors()]
        return JSONResponse({"detail": {"code": "invalid", "fields": fields}}, 422)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        api = request.url.path.startswith("/api/")
        if api and request.method not in {"GET", "HEAD"}:
            origin = urlsplit(request.headers.get("origin", "")).netloc
            host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
            # The extension's own pages are the one other place that may ask.
            ours = origin == host or request.headers.get("origin") == EXTENSION
            if not ours or request.headers.get("x-sevaidesk") != "1":
                return JSONResponse({"detail": {"code": "origin"}}, 403)
            try:
                length = int(request.headers.get("content-length", ""))
            except ValueError:
                return JSONResponse({"detail": {"code": "length"}}, 411)
            if length > MAX_BODY:
                return JSONResponse({"detail": {"code": "too_large"}}, 413)
            # Public pages of the catalogue stay open. Everything that does work needs a person.
            if settings.hosted and not accounts.on:
                return JSONResponse({"detail": {"code": "accounts_unavailable"}}, 503)
            if accounts.on and not request.url.path.startswith("/api/auth/"):
                token = request.cookies.get(ACCESS, "")
                try:
                    known = await asyncio.to_thread(accounts.signed_in, token)
                except HTTPException as error:
                    return JSONResponse({"detail": error.detail}, error.status_code)
                if not known:
                    return JSONResponse({"detail": {"code": "signed_out"}}, 401)
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers[name] = value
        used = getattr(request.state, "sarvam", None)
        if used and used.trace:
            # What this call cost, so the operator can see it. No content is included.
            response.headers["X-Used"] = json.dumps(used.trace)
        if api and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "no-store"
        return response

    app.include_router(account_routes(accounts, settings.hosted))

    @app.get("/api/health")
    async def health(request: Request):
        return {"ok": True, "ai": ai_mode(request), "services": len(services())}

    @app.get("/api/services")
    async def list_services():
        return {
            "categories": categories(),
            "states": list(states().values()),
            "services": [s.summary for s in services().values()],
        }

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
            "services": [s.summary for s in find_services(body.text, state=body.state)],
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
        events = run_turn(body, provider, official)
        # The first model call runs before the reply starts, so a bad key still gives a clear error.
        first = await call(next, events)
        return StreamingResponse(
            as_lines(first, events),
            media_type="application/x-ndjson",
            headers={"X-Accel-Buffering": "no"},
        )

    @app.post("/api/match")
    async def match(body: MatchBody, request: Request):
        """Which detail each box of a form asks for. Sees the form's words, never a value."""
        return {"matches": await call(match_boxes, body, live(request))}

    @app.post("/api/desk")
    async def desk(body: DeskTurn, request: Request):
        """The next action beside a portal's form."""
        provider = live(request)
        no_identity_numbers(body.text)
        return await call(desk_turn, body, provider)

    @app.post("/api/key")
    async def check_key(request: Request):
        """Tells whether the operator's own key works. Free of charge."""
        if not own_key(request):
            raise HTTPException(422, {"code": "provider_key"})
        await call(live(request).check_key)
        return {"ok": True}

    async def picture(request: Request, consent: bool, most: int = 1_500_000) -> bytes:
        if not consent:
            raise HTTPException(400, {"code": "consent"})
        data = await request.body()
        if not data.startswith(b"\xff\xd8\xff") or len(data) > most:
            raise HTTPException(415, {"code": "file_type"})
        return data

    @app.post("/api/look")
    async def look(request: Request, consent: bool = False):
        """Finds, turns, names and first-reads one photographed page."""
        provider = live(request)
        return await call(provider.look, await picture(request, consent))

    @app.post("/api/read")
    async def read(request: Request, consent: bool = False):
        """Reads the page that the browser cut out and straightened, with two models."""
        provider = live(request)
        return await call(provider.read_page, await picture(request, consent, 2_000_000))

    @app.post("/api/portrait")
    async def portrait(request: Request, consent: bool = False):
        """Finds the photo and the head in a picture of a person. The browser cuts it."""
        provider = live(request)
        return await call(provider.portrait, await picture(request, consent))

    @app.post("/api/tamil-name")
    async def tamil_name(body: NameBody, request: Request):
        """A customer's name in Tamil letters, for forms that ask for both."""
        return {"name": await call(live(request).in_tamil, body.name)}

    @app.post("/api/judge")
    async def judge(body: JudgeBody, request: Request):
        """How likely two written names are one person. It never settles a difference."""
        provider = live(request)
        found = await call(provider.same_person, [(p.a, p.b) for p in body.pairs])
        return {"same": dict(zip((p.id for p in body.pairs), found, strict=True))}

    @app.post("/api/note")
    async def note(body: NoteBody, request: Request):
        """The papers still to bring, in the customer's language. Holds no personal data."""
        provider = live(request)
        service = services().get(body.service_id)
        if not service:
            raise HTTPException(404, {"code": "unknown_service"})
        states = evaluate(service, body.answers, body.files, body.done)["requirements"]
        wanted = {r["id"] for r in states if r["status"] in {"missing", "fix"}}
        tamil = body.language == "ta"
        papers = [r for r in service.requirements if r.id in wanted]
        lines = [service.label_ta if tamil else service.label_en]
        lines += [f"- {r.label_ta if tamil else r.label_en}" for r in papers]
        if not tamil and body.language != "en":
            text = await call(provider.translate, "\n".join(lines), f"{body.language}-IN")
        else:
            text = "\n".join(lines)
        return {"text": text, "papers": len(papers)}

    @app.post("/api/letter")
    async def letter(body: LetterBody, request: Request):
        """A draft with marks instead of the customer's details, which never come here."""
        provider = live(request)
        no_identity_numbers(body.about)
        return {"text": await call(write_letter, body, provider)}

    @app.post("/api/transcribe")
    async def transcribe(
        request: Request,
        language: Lang = "ta",
        tidy: bool = False,
    ):
        """Speech at the counter. `language` is the one most spoken there, not a limit."""
        provider = live(request)
        clip = await request.body()
        try:
            wav_seconds(clip)
        except Exception as error:
            raise HTTPException(422, {"code": "audio"}) from error
        if tidy:
            return {"text": await call(tidy_speech, clip, provider, language)}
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
        """Reads a reply or a customer's note aloud."""
        provider = live(request)
        no_identity_numbers(body.text)
        audio = await call(provider.speak, spoken(body.text), f"{body.lang}-IN", body.feeling)
        return Response(audio, media_type="audio/mpeg")

    @app.post("/api/call")
    async def ring(body: CallBody, request: Request):
        """Rings one customer through the operator's own calling agent."""
        key = request.headers.get("x-calling-key", "").strip()
        if not OWN_KEY.fullmatch(key):
            raise HTTPException(422, {"code": "call_key"})
        no_identity_numbers(body.words)
        try:
            return {"id": await asyncio.to_thread(calls.ring, body, key)}
        except CallProblem as error:
            raise HTTPException(502, {"code": error.code}) from error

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
        return {"token": f"{job}.{sign(job, request)}"}

    @app.post("/api/extract/result")
    async def extract_result(body: TokenBody, request: Request):
        provider = live(request)
        job, _, signature = body.token.rpartition(".")
        if not hmac.compare_digest(signature.encode(), sign(job, request).encode()):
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
