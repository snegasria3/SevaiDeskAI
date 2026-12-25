from collections.abc import Callable
from dataclasses import dataclass, field
from secrets import token_urlsafe
from time import time
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from .assistant_api import LocalCalls, assistant_router
from .catalogue import Service, load_catalogue
from .centre import agent, applications, auth, records, vault
from .centre.core import Centre
from .checklist import Entry, ReviewStore
from .evidence_api import evidence_routes
from .settings import ROOT, Settings
from .studio_api import install_studio
from .workspace import Workspace, install_workspace


class Intake(BaseModel):
    model_config = ConfigDict(extra="forbid")
    service_id: str = Field(max_length=32)
    synthetic_consent: StrictBool


class Job(BaseModel):
    id: str
    service_id: str
    state: Literal["intake"] = "intake"
    version: int = 1
    expires_at: int


@dataclass
class Session:
    expires_at: int
    jobs: dict[str, Job] = field(default_factory=dict)


def create_app(settings: Settings | None = None, clock: Callable[[], float] = time) -> FastAPI:
    config = settings or Settings()
    app = FastAPI(title="SevaiDesk AI", version="0.1.0")
    catalogue = load_catalogue()
    budget = LocalCalls(config)
    app.include_router(assistant_router(config, catalogue, budget))
    sessions: dict[str, Session] = {}
    reviews = ReviewStore()
    workspace = Workspace(config)
    cookie = "sevai_session"
    ttl = config.session_ttl_minutes * 60

    def session(request: Request) -> Session | None:
        now = clock()
        for key in [k for k, s in sessions.items() if s.expires_at <= now]:
            for expired_id in sessions[key].jobs:
                reviews.discard(expired_id)
                workspace.discard(expired_id)
            del sessions[key]
        return sessions.get(request.cookies.get(cookie, ""))

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if request.method not in {"GET", "HEAD"} and (
            request.headers.get("origin") != config.permitted_origin
            or request.headers.get("sec-fetch-site") == "cross-site"
        ):
            return Response(status_code=403)
        response = await call_next(request)
        if request.url.path.startswith("/api"):
            response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.get("/api/health")
    async def health() -> dict[str, str | bool]:
        return {"status": "ok", "mode": "synthetic", "live_ai": False, "uploads": False}

    @app.get("/api/services")
    async def services() -> list[Service]:
        return list(catalogue.values())

    @app.get("/api/services/{service_id}")
    async def service(service_id: str) -> Service:
        if service_id not in catalogue:
            raise HTTPException(404, "Unknown service")
        return catalogue[service_id]

    @app.get("/api/jobs")
    async def jobs(request: Request) -> list[Job]:
        owner = session(request)
        return list(reversed(owner.jobs.values())) if owner else []

    @app.post("/api/jobs", status_code=201)
    async def create(data: Intake, request: Request, response: Response) -> Job:
        if not data.synthetic_consent:
            raise HTTPException(400, "Confirm synthetic data only")
        await service(data.service_id)
        owner = session(request)
        if not owner:
            if len(sessions) >= 200:
                raise HTTPException(429, "Demo capacity reached")
            token = token_urlsafe(32)
            owner = sessions[token] = Session(int(clock()) + ttl)
            response.set_cookie(
                cookie,
                token,
                max_age=ttl,
                httponly=True,
                samesite="lax",
                secure=config.permitted_origin.startswith("https://"),
            )
        if len(owner.jobs) >= 10:
            raise HTTPException(429, "Delete an older demo job first")
        job = Job(id=token_urlsafe(24), service_id=data.service_id, expires_at=owner.expires_at)
        owner.jobs[job.id] = job
        return job

    def owned(request: Request, job_id: str) -> tuple[Session, Job]:
        owner = session(request)
        if owner is None or job_id not in owner.jobs:
            raise HTTPException(404, "Demo job expired or unavailable")
        return owner, owner.jobs[job_id]

    @app.get("/api/jobs/{job_id}")
    async def read(job_id: str, request: Request) -> Job:
        return owned(request, job_id)[1]

    @app.delete("/api/jobs/{job_id}")
    async def delete(job_id: str, version: int, request: Request) -> dict[str, int]:
        owner, job = owned(request, job_id)
        if version != job.version:
            raise HTTPException(409, "Refresh before deleting")
        reviews.discard(job_id)
        workspace.discard(job_id)
        del owner.jobs[job_id]
        return {"version": version + 1}

    @app.get("/api/jobs/{job_id}/checklist")
    async def get_list(request: Request, job_id: str):
        _, job = owned(request, job_id)
        if job.service_id != reviews.guide.service:
            raise HTTPException(404, "No verified list")
        return {"version": job.version, "items": reviews.read(job_id), "sources": reviews.refs}

    @app.patch("/api/jobs/{job_id}/checklist")
    async def change_mark(request: Request, job_id: str, entry: Entry):
        _, job = owned(request, job_id)
        if job.service_id != reviews.guide.service:
            raise HTTPException(404, "No verified list")
        if job.version != entry.version:
            raise HTTPException(409, "Reopen this job")
        try:
            reviews.update(job_id, entry)
        except ValueError as error:
            raise HTTPException(422, "Unknown evidence item") from error
        job.version += 1
        return await get_list(request, job_id)

    evidence_routes(app, owned, budget)
    install_studio(app, owned, catalogue)
    install_workspace(app, owned, catalogue, workspace)
    centre = Centre(config, clock)
    saved = applications.Applications(workspace.forms, catalogue)
    app.state.centre = centre
    for router in (
        auth.router(centre),
        records.router(centre),
        vault.router(centre, budget),
        applications.router(centre, saved),
        agent.router(centre, saved, budget),
    ):
        app.include_router(router)

    @app.get("/api/{unknown:path}", include_in_schema=False)
    async def unknown_route(unknown: str) -> None:
        raise HTTPException(404, "Unknown API route")

    dist = ROOT / "frontend" / "dist"
    if (dist / "index.html").is_file():
        app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
    return app


app = create_app()
