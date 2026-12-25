"""Shared state, authentication dependency, audit and lookups scoped to one centre."""

import hashlib
import hmac
import re
from collections.abc import Callable
from dataclasses import dataclass
from secrets import token_urlsafe
from urllib.parse import urlsplit

from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error
from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..settings import Settings
from .crypto import Vault, has_aadhaar, load_key
from .db import Audit, Base, Customer, Event, Login, Operator, connect

COOKIE = "sevai_operator"
IDLE_SECONDS = 30 * 60
DAY = 86400
hasher = PasswordHasher()  # Argon2id with the library's current defaults
DUMMY_HASH = hasher.hash(token_urlsafe(16))


def new_id() -> str:
    return token_urlsafe(18)


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def verify_password(stored: str, password: str) -> bool:
    try:
        return hasher.verify(stored, password)
    except Argon2Error:
        return False


def refuse_aadhaar(*texts: str) -> None:
    if any(has_aadhaar(t) for t in texts):
        raise HTTPException(422, "Aadhaar numbers are not stored. Remove it and try again.")


class Centre:
    """Database and file vault, opened on first use so a disabled build creates nothing."""

    def __init__(self, settings: Settings, clock: Callable[[], float]):
        self.settings = settings
        self.clock = clock
        self._ready = None

    def open(self):
        if self._ready is None:
            folder = self.settings.data_dir
            folder.mkdir(parents=True, exist_ok=True)
            key = load_key(self.settings.vault_key.get_secret_value(), self.settings.vault_key_file)
            url = self.settings.database_url or (
                "sqlite:///" + (folder / "sevaidesk.db").resolve().as_posix()
            )
            engine, sessions = connect(url)
            self._ready = engine, sessions, Vault(key, folder / "files")
        return self._ready

    @property
    def vault(self) -> Vault:
        return self.open()[2]

    def close(self) -> None:
        if self._ready:
            self._ready[0].dispose()
            self._ready = None

    def available(self, request: Request) -> bool:
        """Stored records stay on the operator's own computer until a security review."""
        local = {"127.0.0.1", "localhost"}
        return bool(
            self.settings.vault_enabled
            and request.client
            and request.client.host in {"127.0.0.1", "::1"}
            and request.url.hostname in local
            and urlsplit(self.settings.permitted_origin).hostname in local
        )


@dataclass
class Context:
    centre: Centre
    db: Session
    operator: Operator
    login: Login

    @property
    def vault(self) -> Vault:
        return self.centre.vault

    def now(self) -> float:
        return self.centre.clock()

    def get[M: Base](self, model: type[M], key: str) -> M:
        """Anything belonging to another centre looks exactly like a missing record."""
        row = self.db.get(model, key)
        if row is None or getattr(row, "centre_id", None) != self.operator.centre_id:
            raise HTTPException(404, "Record not found")
        return row

    def rows[M: Base](self, model: type[M], *where, order=None) -> list[M]:
        column = model.__table__.c.centre_id
        query = select(model).where(column == self.operator.centre_id, *where)
        if order is not None:
            query = query.order_by(order)
        return list(self.db.scalars(query))

    def audit(self, action: str, resource: str, outcome: str = "ok") -> None:
        self.db.add(
            Audit(
                centre_id=self.operator.centre_id,
                operator_id=self.operator.id,
                action=action,
                resource=resource,
                outcome=outcome,
                at=self.now(),
            )
        )

    def record(self, action: str, customer: Customer, application_id: str | None = None) -> None:
        self.db.add(
            Event(
                centre_id=self.operator.centre_id,
                customer_id=customer.id,
                application_id=application_id,
                operator_id=self.operator.id,
                action=action,
                at=self.now(),
            )
        )
        self.audit(action, application_id or customer.id)


def signed_in(centre: Centre):
    """Dependency: a live session, plus the CSRF token on anything that changes data."""

    def dependency(request: Request):
        if not centre.available(request):
            raise HTTPException(403, "The centre workspace runs only on the operator's computer")
        token = request.cookies.get(COOKIE, "")
        with centre.open()[1]() as db:
            login = db.get(Login, digest(token)) if re.fullmatch(r"[\w-]{20,100}", token) else None
            now = centre.clock()
            operator = db.get(Operator, login.operator_id) if login else None
            if (
                login is None
                or operator is None
                or not operator.active
                or login.expires_at <= now
                or login.seen_at + IDLE_SECONDS <= now
            ):
                raise HTTPException(401, "Sign in again")
            if request.method not in {"GET", "HEAD"} and not hmac.compare_digest(
                request.headers.get("x-csrf-token", "").encode(), login.csrf.encode()
            ):
                raise HTTPException(403, "Reload the page and try again")
            login.seen_at = now
            db.commit()
            yield Context(centre, db, operator, login)

    return dependency
