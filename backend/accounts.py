"""Operator accounts, kept by Supabase Auth.

The browser talks only to this server. Tokens stay in HttpOnly cookies, so a script in the page
can never read them. Without Supabase settings the app uses accounts on the computer instead.
"""

import base64
import hashlib
import json
import secrets
import threading
import time
from collections import OrderedDict, deque
from typing import Any, Literal
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, Field

from .config import Settings

ACCESS, REFRESH, VERIFIER = "sd_access", "sd_refresh", "sd_verifier"
WORKING_DAY = 8 * 3600
REMEMBER = 60  # Seconds a checked token is trusted before Supabase is asked again.
TRIES, WINDOW = 8, 900

# Supabase error code -> status and our code. Anything else means the service had a problem.
ERRORS = {
    "invalid_credentials": (401, "bad_login"),
    "email_not_confirmed": (403, "confirm_email"),
    "user_already_exists": (409, "have_account"),
    "email_exists": (409, "have_account"),
    "weak_password": (422, "weak_password"),
    "email_address_invalid": (422, "bad_email"),
    "validation_failed": (422, "bad_email"),
    "signup_disabled": (403, "signup_closed"),
    "over_request_rate_limit": (429, "slow_down"),
    "over_email_send_rate_limit": (429, "slow_down"),
}


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    email: str = Field(max_length=200, pattern=r"^\S+@\S+\.\S+$")
    password: str = Field(min_length=1, max_length=72)


class SignUp(Login):
    password: str = Field(min_length=10, max_length=72)
    name: str = Field(min_length=1, max_length=60)
    centre: str = Field("", max_length=80)
    phone: str = Field("", pattern=r"^([6-9]\d{9})?$")
    state: str = Field("TN", pattern=r"^[A-Z]{2}$")


class SignedOut(Exception):
    pass


def about(token: str) -> dict[str, str]:
    """The phone number and state given at sign-up. Read from a token Supabase just accepted."""
    try:
        body = token.split(".")[1]
        own = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))["user_metadata"]
        return {k: str(own.get(k) or "")[:15] for k in ("phone", "state")}
    except (IndexError, KeyError, ValueError, TypeError, AttributeError):
        return {"phone": "", "state": ""}


class Accounts:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.url = settings.supabase_url.strip().rstrip("/")
        key = settings.supabase_publishable_key.get_secret_value().strip()
        self.on = bool(self.url and key)
        self.http = httpx.Client(
            base_url=self.url or "http://localhost",
            headers={"apikey": key},
            timeout=10,
            transport=transport,
        )
        self.lock = threading.Lock()
        self.known: OrderedDict[str, float] = OrderedDict()
        self.failures: OrderedDict[str, deque[float]] = OrderedDict()
        self.google = (False, 0.0)

    def call(self, method: str, path: str, token: str = "", **options: Any) -> Any:
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        try:
            r = self.http.request(method, path, headers=headers, **options)
            body = r.json() if r.content else None
        except (httpx.HTTPError, ValueError) as error:
            raise HTTPException(502, {"code": "accounts_down"}) from error
        if r.is_success:
            return body
        code = body.get("error_code", "") if isinstance(body, dict) else ""
        if code in ERRORS:
            status, ours = ERRORS[code]
            raise HTTPException(status, {"code": ours})
        if token and r.status_code in {401, 403}:
            raise SignedOut
        if r.status_code == 429:
            raise HTTPException(429, {"code": "slow_down"})
        if r.status_code == 404 and path.startswith("/rest/"):
            raise HTTPException(503, {"code": "accounts_setup"})  # schema.sql has not been run.
        if r.status_code < 500:
            raise HTTPException(400, {"code": "refused"})
        raise HTTPException(502, {"code": "accounts_down"})

    # Password guessing. Counted per address on each server copy, on top of Supabase's own limits.
    def recent_failures(self, email: str) -> deque[float]:
        who = hashlib.sha256(email.strip().casefold().encode()).hexdigest()
        tries = self.failures.setdefault(who, deque(maxlen=TRIES))
        self.failures.move_to_end(who)
        while len(self.failures) > 5000:
            self.failures.popitem(last=False)
        while tries and tries[0] < time.time() - WINDOW:
            tries.popleft()
        return tries

    def sign_in(self, body: Login) -> dict[str, Any]:
        with self.lock:
            if len(self.recent_failures(body.email)) >= TRIES:
                raise HTTPException(429, {"code": "slow_down"})
        login = {"email": body.email, "password": body.password}
        try:
            session = self.call("POST", "/auth/v1/token?grant_type=password", json=login)
        except HTTPException as error:
            if error.status_code == 401:
                with self.lock:
                    self.recent_failures(body.email).append(time.time())
            raise
        with self.lock:
            self.recent_failures(body.email).clear()
        return session

    def sign_up(self, body: SignUp) -> dict[str, Any]:
        own = {
            "name": body.name.strip(),
            "centre": body.centre.strip(),
            "phone": body.phone,
            "state": body.state,
        }
        new = {"email": body.email, "password": body.password, "data": own}
        return self.call("POST", "/auth/v1/signup", json=new)

    def signed_in(self, token: str) -> bool:
        """Asks Supabase, so a session ended elsewhere stops working here within a minute."""
        if not token:
            return False
        mark = hashlib.sha256(token.encode()).hexdigest()
        with self.lock:
            if self.known.get(mark, 0) > time.time():
                return True
        try:
            self.call("GET", "/auth/v1/user", token)
        except SignedOut:
            return False
        with self.lock:
            self.known[mark] = time.time() + REMEMBER
            while len(self.known) > 2000:
                self.known.popitem(last=False)
        return True

    def forget(self, token: str) -> None:
        with self.lock:
            self.known.pop(hashlib.sha256(token.encode()).hexdigest(), None)

    def has_google(self) -> bool:
        on, until = self.google
        if time.time() > until:
            try:
                found = self.call("GET", "/auth/v1/settings")
                on = bool(found["external"].get("google"))
            except (HTTPException, SignedOut, KeyError, TypeError):
                on = False
            self.google = (on, time.time() + 300)
        return on


def account_routes(accounts: Accounts, hosted: bool) -> APIRouter:
    api = APIRouter(prefix="/api/auth")

    def site(request: Request) -> str:
        host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
        return f"{'https' if hosted else request.url.scheme}://{host}"

    def cookie(
        response: Response,
        name: str,
        value: str,
        seconds: int,
        path: str = "/api",
        samesite: Literal["lax", "strict"] = "strict",
    ) -> None:
        response.set_cookie(
            name, value, max_age=seconds, path=path, secure=hosted, httponly=True, samesite=samesite
        )

    def keep(response: Response, session: dict[str, Any]) -> None:
        cookie(response, ACCESS, session["access_token"], int(session.get("expires_in", 3600)))
        cookie(response, REFRESH, session["refresh_token"], WORKING_DAY, "/api/auth")

    def drop(response: Response) -> None:
        response.delete_cookie(ACCESS, path="/api")
        response.delete_cookie(REFRESH, path="/api/auth")

    def needed() -> None:
        if not accounts.on:
            raise HTTPException(404, {"code": "not_found"})

    @api.get("/options")
    def options():
        if hosted and not accounts.on:
            raise HTTPException(503, {"code": "accounts_unavailable"})
        return {
            "accounts": "cloud" if accounts.on else "device",
            "google": accounts.on and accounts.has_google(),
        }

    @api.post("/signup")
    def sign_up(body: SignUp, response: Response):
        needed()
        session = accounts.sign_up(body)
        if "access_token" not in session:
            return {"signed_in": False}  # Supabase has sent an email to confirm first.
        keep(response, session)
        return {"signed_in": True}

    @api.post("/signin")
    def sign_in(body: Login, response: Response):
        needed()
        keep(response, accounts.sign_in(body))
        return {"signed_in": True}

    @api.get("/google")
    def google(request: Request):
        """Starts Google sign-in. The secret half of the pair stays in this browser's cookie."""
        needed()
        verifier = secrets.token_urlsafe(48)
        digest = hashlib.sha256(verifier.encode()).digest()
        query = urlencode(
            {
                "provider": "google",
                "redirect_to": site(request) + "/api/auth/callback",
                "code_challenge": base64.urlsafe_b64encode(digest).rstrip(b"=").decode(),
                "code_challenge_method": "s256",
            }
        )
        response = RedirectResponse(f"{accounts.url}/auth/v1/authorize?{query}", 303)
        cookie(response, VERIFIER, verifier, 600, "/api/auth", "lax")
        return response

    @api.get("/callback")
    def callback(request: Request, code: str = ""):
        needed()
        verifier = request.cookies.get(VERIFIER, "")
        response = RedirectResponse("/", 303)
        try:
            if not code or not verifier:
                raise SignedOut
            pair = {"auth_code": code, "code_verifier": verifier}
            keep(response, accounts.call("POST", "/auth/v1/token?grant_type=pkce", json=pair))
        except (HTTPException, SignedOut):
            response = RedirectResponse("/signin/problem", 303)
        response.delete_cookie(VERIFIER, path="/api/auth")
        return response

    @api.post("/session")
    def session(request: Request, response: Response):
        """Who is signed in, renewing an old session. Also gives the key to this device's cases."""
        needed()
        ended = HTTPException(401, {"code": "signed_out"})

        def account(token: str) -> dict[str, Any]:
            found = accounts.call("POST", "/rest/v1/rpc/open_account", token, json={})
            return {**found, **about(token)}

        token = request.cookies.get(ACCESS, "")
        if token:
            try:
                return account(token)
            except SignedOut:
                pass
        old = request.cookies.get(REFRESH, "")
        if not old:
            raise ended
        try:
            fresh = accounts.call(
                "POST", "/auth/v1/token?grant_type=refresh_token", json={"refresh_token": old}
            )
        except HTTPException as error:
            # A refused renewal is an ended session. Supabase being down is not.
            raise ended if error.status_code == 400 else error from error
        keep(response, fresh)
        try:
            return account(fresh["access_token"])
        except SignedOut as error:
            raise ended from error

    @api.post("/signout")
    def sign_out(request: Request, response: Response):
        needed()
        token = request.cookies.get(ACCESS, "")
        if token:
            accounts.forget(token)
            try:
                accounts.call("POST", "/auth/v1/logout?scope=local", token)
            except (HTTPException, SignedOut):
                pass  # The cookies go either way.
        drop(response)
        return {"ok": True}

    @api.post("/delete")
    def delete(request: Request, response: Response):
        needed()
        token = request.cookies.get(ACCESS, "")
        try:
            if not token:
                raise SignedOut
            accounts.call("POST", "/rest/v1/rpc/delete_account", token, json={})
        except SignedOut as error:
            raise HTTPException(401, {"code": "signed_out"}) from error
        accounts.forget(token)
        drop(response)
        return {"ok": True}

    return api
