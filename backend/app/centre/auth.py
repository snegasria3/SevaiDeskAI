"""Operator sign-in, password change and deactivation."""

from collections import deque
from secrets import token_urlsafe

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select

from . import core
from .db import Audit, Login, Operator
from .db import Centre as CentreRow

LOCK_AFTER, LOCK_SECONDS = 5, 15 * 60


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=200)


class NewPassword(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current: str = Field(max_length=200)
    new: str = Field(min_length=10, max_length=200)


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=80)


def router(centre: core.Centre) -> APIRouter:
    api = APIRouter(prefix="/api/v1/auth")
    auth = Depends(core.signed_in(centre))
    recent: deque[float] = deque()

    def public(db, operator: Operator, csrf: str) -> dict:
        row = db.get(CentreRow, operator.centre_id)
        return {
            "username": operator.username,
            "name": operator.name,
            "role": operator.role,
            "centre": row.name if row else "",
            "csrf": csrf,
        }

    @api.get("/status")
    def status(request: Request):
        return {"enabled": centre.available(request)}

    @api.post("/login")
    def login(body: Credentials, request: Request, response: Response):
        if not centre.available(request):
            raise HTTPException(403, "The centre workspace runs only on the operator's computer")
        now = centre.clock()
        while recent and recent[0] <= now - 60:
            recent.popleft()
        if len(recent) >= 20:
            raise HTTPException(429, "Too many attempts. Wait a minute.")
        recent.append(now)
        with centre.open()[1]() as db:
            operator = db.scalar(
                select(Operator).where(Operator.username == body.username.strip().lower())
            )
            stored = operator.password_hash if operator else core.DUMMY_HASH
            correct = core.verify_password(stored, body.password)
            if not operator or not operator.active or operator.locked_until > now or not correct:
                if operator:
                    operator.failed += 1
                    if operator.failed >= LOCK_AFTER:
                        operator.failed, operator.locked_until = 0, now + LOCK_SECONDS
                    db.add(
                        Audit(
                            centre_id=operator.centre_id,
                            operator_id=operator.id,
                            action="login",
                            resource=operator.id,
                            outcome="refused",
                            at=now,
                        )
                    )
                    db.commit()
                raise HTTPException(401, "Wrong username or password, or the account is locked")
            operator.failed = 0
            db.execute(delete(Login).where(Login.expires_at <= now))
            token, csrf = token_urlsafe(32), token_urlsafe(32)
            ttl = centre.settings.operator_session_minutes * 60
            db.add(
                Login(
                    token_hash=core.digest(token),
                    operator_id=operator.id,
                    csrf=csrf,
                    seen_at=now,
                    expires_at=now + ttl,
                )
            )
            db.commit()
            response.set_cookie(
                core.COOKIE,
                token,
                max_age=ttl,
                httponly=True,
                samesite="strict",
                secure=centre.settings.permitted_origin.startswith("https://"),
            )
            return public(db, operator, csrf)

    @api.get("/me")
    def me(ctx: core.Context = auth):
        return public(ctx.db, ctx.operator, ctx.login.csrf)

    @api.patch("/me")
    def rename(body: Profile, ctx: core.Context = auth):
        ctx.operator = ctx.db.merge(ctx.operator)
        core.refuse_aadhaar(body.name)
        ctx.operator.name = body.name
        ctx.audit("profile_updated", ctx.operator.id)
        ctx.db.commit()
        return public(ctx.db, ctx.operator, ctx.login.csrf)

    @api.post("/logout", status_code=204)
    def logout(response: Response, ctx: core.Context = auth):
        ctx.db.execute(delete(Login).where(Login.token_hash == ctx.login.token_hash))
        ctx.db.commit()
        response.delete_cookie(core.COOKIE)

    @api.post("/password", status_code=204)
    def password(body: NewPassword, ctx: core.Context = auth):
        operator = ctx.db.merge(ctx.operator)
        if not core.verify_password(operator.password_hash, body.current):
            raise HTTPException(400, "The current password is wrong")
        operator.password_hash = core.hasher.hash(body.new)
        # Every other signed-in browser is signed out.
        ctx.db.execute(
            delete(Login).where(
                Login.operator_id == operator.id, Login.token_hash != ctx.login.token_hash
            )
        )
        ctx.audit("password_changed", operator.id)
        ctx.db.commit()

    def owner_only(ctx: core.Context) -> None:
        if ctx.operator.role != "owner":
            raise HTTPException(403, "Only the centre owner can do this")

    @api.get("/operators")
    def operators(ctx: core.Context = auth):
        owner_only(ctx)
        return [
            {"id": o.id, "username": o.username, "name": o.name, "active": o.active}
            for o in ctx.rows(Operator)
        ]

    @api.post("/operators/{operator_id}/deactivate", status_code=204)
    def deactivate(operator_id: str, ctx: core.Context = auth):
        owner_only(ctx)
        operator = ctx.get(Operator, operator_id)
        if operator.id == ctx.operator.id:
            raise HTTPException(400, "You cannot deactivate yourself")
        operator.active = False
        ctx.db.execute(delete(Login).where(Login.operator_id == operator.id))
        ctx.audit("operator_deactivated", operator.id)
        ctx.db.commit()

    return api
