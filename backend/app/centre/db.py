"""Relational records. Personal values are stored encrypted in the `data`/`value` columns."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import ForeignKey, LargeBinary, String, UniqueConstraint, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


class Base(DeclarativeBase):
    pass


def ident() -> Mapped[str]:
    return mapped_column(String(40), primary_key=True)


def link(target: str, **kwargs):
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), index=True, **kwargs)


class Centre(Base):
    __tablename__ = "centres"
    id: Mapped[str] = ident()
    name: Mapped[str] = mapped_column(String(120), unique=True)
    next_customer: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[float]


class Operator(Base):
    __tablename__ = "operators"
    id: Mapped[str] = ident()
    centre_id: Mapped[str] = link("centres.id")
    username: Mapped[str] = mapped_column(String(60), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(16))
    password_hash: Mapped[str] = mapped_column(String(200))
    active: Mapped[bool] = mapped_column(default=True)
    failed: Mapped[int] = mapped_column(default=0)
    locked_until: Mapped[float] = mapped_column(default=0)


class Login(Base):
    __tablename__ = "operator_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    operator_id: Mapped[str] = link("operators.id")
    csrf: Mapped[str] = mapped_column(String(64))
    seen_at: Mapped[float]
    expires_at: Mapped[float]


class Customer(Base):
    __tablename__ = "customers"
    __table_args__ = (
        UniqueConstraint("centre_id", "number"),
        UniqueConstraint("centre_id", "can_index"),
    )
    id: Mapped[str] = ident()
    centre_id: Mapped[str] = link("centres.id")
    number: Mapped[int]
    can_index: Mapped[str | None] = mapped_column(String(64))
    mobile_index: Mapped[str | None] = mapped_column(String(64), index=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    status: Mapped[str] = mapped_column(String(16), default="active")
    created_by: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[float]
    updated_at: Mapped[float]
    version: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": version}

    @property
    def public_id(self) -> str:
        return f"SD-{self.number:06d}"


class Consent(Base):
    __tablename__ = "customer_consents"
    id: Mapped[str] = ident()
    centre_id: Mapped[str] = link("centres.id")
    customer_id: Mapped[str] = link("customers.id")
    mode: Mapped[str] = mapped_column(String(16))  # temporary | retain | metadata
    external_ai: Mapped[bool] = mapped_column(default=False)
    purpose: Mapped[str] = mapped_column(String(200))
    notice_version: Mapped[str] = mapped_column(String(16))
    method: Mapped[str] = mapped_column(String(24))
    operator_id: Mapped[str] = mapped_column(String(40))
    granted_at: Mapped[float]
    expires_at: Mapped[float]
    withdrawn_at: Mapped[float | None]


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[str] = ident()
    centre_id: Mapped[str] = link("centres.id")
    customer_id: Mapped[str] = link("customers.id")
    consent_id: Mapped[str] = link("customer_consents.id")
    type: Mapped[str] = mapped_column(String(32))
    retention: Mapped[str] = mapped_column(String(16))
    delete_after: Mapped[float]
    reviewed_by: Mapped[str | None] = mapped_column(String(40))
    issue_date: Mapped[str | None] = mapped_column(String(10))
    expiry_date: Mapped[str | None] = mapped_column(String(10))
    created_at: Mapped[float]


class DocumentVersion(Base):
    __tablename__ = "document_versions"
    __table_args__ = (UniqueConstraint("document_id", "number"),)
    id: Mapped[str] = ident()
    document_id: Mapped[str] = link("documents.id")
    number: Mapped[int]
    storage_key: Mapped[str | None] = mapped_column(String(48))  # None: metadata only
    data: Mapped[bytes] = mapped_column(LargeBinary)  # filename and inspection
    checksum: Mapped[str] = mapped_column(String(64), index=True)
    size: Mapped[int]
    uploaded_by: Mapped[str] = mapped_column(String(40))
    uploaded_at: Mapped[float]


class Field(Base):
    __tablename__ = "customer_fields"
    id: Mapped[str] = ident()
    centre_id: Mapped[str] = link("centres.id")
    customer_id: Mapped[str] = link("customers.id")
    key: Mapped[str] = mapped_column(String(40))
    value: Mapped[bytes] = mapped_column(LargeBinary)
    source: Mapped[str] = mapped_column(String(16))  # operator | application | sarvam
    document_id: Mapped[str | None] = link("documents.id")
    status: Mapped[str] = mapped_column(String(16))  # proposed | confirmed | superseded
    created_at: Mapped[float]
    confirmed_by: Mapped[str | None] = mapped_column(String(40))
    confirmed_at: Mapped[float | None]


class Application(Base):
    __tablename__ = "applications"
    id: Mapped[str] = ident()
    centre_id: Mapped[str] = link("centres.id")
    customer_id: Mapped[str] = link("customers.id")
    service_id: Mapped[str] = mapped_column(String(32))
    operator_id: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(24), default="draft")
    form_edition: Mapped[str] = mapped_column(String(60))
    data: Mapped[bytes] = mapped_column(LargeBinary)  # values, rows, official reference
    created_at: Mapped[float]
    updated_at: Mapped[float]
    version: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": version}


class Attachment(Base):
    __tablename__ = "application_documents"
    __table_args__ = (UniqueConstraint("application_id", "requirement", "document_id"),)
    id: Mapped[str] = ident()
    application_id: Mapped[str] = link("applications.id")
    document_id: Mapped[str] = link("documents.id")
    version_id: Mapped[str] = link("document_versions.id")
    requirement: Mapped[str] = mapped_column(String(32))
    prepared_key: Mapped[str | None] = mapped_column(String(48))
    prepared_size: Mapped[int | None]
    extension: Mapped[str] = mapped_column(String(4), default="")
    notes: Mapped[str] = mapped_column(String(600), default="")
    problem: Mapped[str] = mapped_column(String(300), default="")


class Event(Base):
    """Customer timeline. Action codes only, never values."""

    __tablename__ = "application_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    centre_id: Mapped[str] = link("centres.id")
    customer_id: Mapped[str] = link("customers.id")
    application_id: Mapped[str | None] = mapped_column(String(40))
    operator_id: Mapped[str] = mapped_column(String(40))
    action: Mapped[str] = mapped_column(String(48))
    at: Mapped[float]


class Audit(Base):
    """Security log that outlives erased customers. Identifiers only."""

    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    centre_id: Mapped[str | None] = mapped_column(String(40), index=True)
    operator_id: Mapped[str | None] = mapped_column(String(40))
    action: Mapped[str] = mapped_column(String(48))
    resource: Mapped[str] = mapped_column(String(48))
    outcome: Mapped[str] = mapped_column(String(16))
    at: Mapped[float]


def alembic_config(url: str) -> Config:
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).parents[2] / "migrations"))
    config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    return config


def connect(url: str):
    engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 10})

    @event.listens_for(engine, "connect")
    def pragmas(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA secure_delete=ON")

    command.upgrade(alembic_config(url), "head")
    return engine, sessionmaker(engine, expire_on_commit=False)
