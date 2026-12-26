"""Customers, consent, reusable facts and the customer timeline."""

import re
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from . import core, vault
from .db import Application, Consent, Customer, Document, Event
from .db import Centre as CentreRow
from .db import Field as Fact

NOTICE_VERSION = "2026-12-26"
NOTICE = {
    "en": "We store these details, encrypted, on this computer to prepare applications. "
    "Documents are kept only for the chosen period. Nothing goes to an AI provider unless "
    "you separately agree; their own retention terms then apply, and deleting here does not "
    "delete their copy. You may see, correct or delete your information, or withdraw consent.",
    "ta": "விண்ணப்பங்களைத் தயாரிக்க இந்த விவரங்கள் இந்தக் கணினியில் குறியாக்கம் செய்து "
    "சேமிக்கப்படும். ஆவணங்கள் தேர்ந்தெடுத்த காலத்திற்கு மட்டும் வைக்கப்படும். நீங்கள் தனியாக "
    "ஒப்புக்கொண்டால் மட்டுமே AI சேவைக்கு அனுப்பப்படும்; அங்கு அவர்களின் சேமிப்பு விதிகள் "
    "பொருந்தும். உங்கள் விவரங்களைப் பார்க்க, திருத்த, நீக்க அல்லது ஒப்புதலைத் திரும்பப் பெறலாம்.",
}
# Saved facts reuse the application form's own field names.
PROFILE = ("name", "name_ta", "mobile", "email", "dob", "address", "permanent_address")
# Keep service-specific choices and identifiers out of unrelated drafts.
REUSABLE = {*PROFILE, "mother", "gender", "marital", "religion"}


class Person(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=80)
    name_ta: str = Field("", max_length=80)
    can: str = Field("", max_length=20)
    mobile: str = Field("", max_length=10)
    email: str = Field("", max_length=120)
    dob: str = Field("", max_length=10)
    address: str = Field("", max_length=300)
    permanent_address: str = Field("", max_length=300)
    language: str = Field("ta", pattern="^(ta|en)$")

    @field_validator("can")
    @classmethod
    def can_shape(cls, value: str) -> str:
        value = re.sub(r"[\s-]", "", value)
        if value and not re.fullmatch(r"[0-9]{6,18}", value):
            raise ValueError("A CAN is digits only, as printed on the official registration")
        return value

    @field_validator("mobile")
    @classmethod
    def mobile_shape(cls, value: str) -> str:
        if value and not re.fullmatch(r"[6-9][0-9]{9}", value):
            raise ValueError("Enter a 10-digit mobile number")
        return value

    @field_validator("dob")
    @classmethod
    def birth(cls, value: str) -> str:
        if value and date.fromisoformat(value) > date.today():
            raise ValueError("Date of birth is in the future")
        return value


class NewConsent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: str = Field(pattern="^(temporary|retain|metadata)$")
    external_ai: StrictBool = False
    method: str = Field(pattern="^(in_person|signed_form)$")
    days: int = Field(365, ge=1, le=1095)
    agreed: StrictBool


class Register(BaseModel):
    model_config = ConfigDict(extra="forbid")
    person: Person
    consent: NewConsent
    synthetic: StrictBool
    not_duplicate: StrictBool = False


class Edit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int
    person: Person


class SaveFact(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    key: str = Field(pattern="^[a-z_]{1,40}$")
    value: str = Field(min_length=1, max_length=300)


class Query(BaseModel):
    """Sent in the body so names and numbers never appear in an address or log."""

    model_config = ConfigDict(extra="forbid")
    q: str = Field("", max_length=80)
    page: int = Field(1, ge=1, le=10000)
    archived: StrictBool = False


class Erase(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirm: str = Field(max_length=16)


def context_for(ctx: core.Context, customer: Customer) -> str:
    return f"{customer.centre_id}:customer:{customer.id}"


def person(ctx: core.Context, customer: Customer) -> dict:
    return ctx.vault.open_json(customer.data, context_for(ctx, customer))


def mask(value: str) -> str:
    return "•" * max(len(value) - 4, 0) + value[-4:] if value else ""


def summary(ctx: core.Context, customer: Customer) -> dict:
    data = person(ctx, customer)
    return {
        "id": customer.id,
        "public_id": customer.public_id,
        "name": data["name"],
        "name_ta": data["name_ta"],
        "mobile": mask(data["mobile"]),
        "can": mask(data["can"]),
        "status": customer.status,
    }


def indexes(ctx: core.Context, data: dict) -> dict:
    centre = ctx.operator.centre_id
    return {
        "can_index": ctx.vault.index(data["can"], centre + ":can") if data["can"] else None,
        "mobile_index": ctx.vault.index(data["mobile"], centre + ":mobile")
        if data["mobile"]
        else None,
    }


def search(ctx: core.Context, query: str, archived: bool = False) -> list[Customer]:
    query = query.strip()
    status = Customer.status == ("archived" if archived else "active")
    found = ctx.rows(Customer, status, order=Customer.number.desc())
    if not query:
        return found
    if match := re.fullmatch(r"(?i)sd-?0*([0-9]{1,9})", query):
        return [c for c in found if c.number == int(match[1])]
    digits = re.sub(r"[\s-]", "", query)
    if digits.isdigit():
        centre = ctx.operator.centre_id
        can = ctx.vault.index(digits, centre + ":can")
        mobile = ctx.vault.index(digits, centre + ":mobile")
        return [c for c in found if can == c.can_index or mobile == c.mobile_index]
    needle = query.casefold()
    # Names are encrypted, so they are matched after decrypting this centre's records.
    return [
        c for c in found if any(needle in person(ctx, c)[k].casefold() for k in ("name", "name_ta"))
    ]


def duplicates(ctx: core.Context, data: dict) -> list[dict]:
    keys = indexes(ctx, data)
    out = []
    for customer in ctx.rows(Customer):
        other = person(ctx, customer)
        reasons = []
        if keys["can_index"] and customer.can_index == keys["can_index"]:
            reasons.append("same CAN")
        if keys["mobile_index"] and customer.mobile_index == keys["mobile_index"]:
            reasons.append("same mobile (may be a relative)")
        if data["name"].casefold() == other["name"].casefold() and data["dob"] == other["dob"]:
            reasons.append("same name and date of birth")
        if reasons:
            out.append(summary(ctx, customer) | {"reasons": reasons})
    return out


def live_consents(ctx: core.Context, customer: Customer) -> list[Consent]:
    return [
        c
        for c in ctx.rows(Consent, Consent.customer_id == customer.id, order=Consent.granted_at)
        if c.withdrawn_at is None and c.expires_at > ctx.now()
    ]


def fact_context(ctx: core.Context, customer_id: str, fact_id: str) -> str:
    return f"{ctx.operator.centre_id}:fact:{customer_id}:{fact_id}"


def facts(ctx: core.Context, customer: Customer) -> list[dict]:
    rows = ctx.rows(Fact, Fact.customer_id == customer.id, order=Fact.created_at)
    out = []
    confirmed = {k: v for k, v in person(ctx, customer).items() if k in PROFILE and v}
    for fact in rows:
        value = ctx.vault.open(fact.value, fact_context(ctx, customer.id, fact.id)).decode()
        if fact.status == "confirmed":
            confirmed[fact.key] = value
        out.append(
            {
                "id": fact.id,
                "key": fact.key,
                "value": value,
                "status": fact.status,
                "source": fact.source,
                "document_id": fact.document_id,
                "at": fact.confirmed_at or fact.created_at,
            }
        )
    for item in out:
        # A different proposed value never replaces a confirmed one by itself.
        item["conflicts_with"] = (
            confirmed.get(item["key"])
            if item["status"] == "proposed"
            and confirmed.get(item["key"], item["value"]).casefold() != item["value"].casefold()
            else None
        )
    return [f for f in out if f["status"] != "superseded"]


def add_fact(
    ctx: core.Context,
    customer: Customer,
    key: str,
    value: str,
    source: str,
    status: str,
    document_id: str | None = None,
) -> Fact:
    core.refuse_aadhaar(value)
    if status == "confirmed":
        for old in ctx.rows(
            Fact, Fact.customer_id == customer.id, Fact.key == key, Fact.status == "confirmed"
        ):
            old.status = "superseded"
    fact_id = core.new_id()
    fact = Fact(
        id=fact_id,
        centre_id=customer.centre_id,
        customer_id=customer.id,
        key=key,
        value=ctx.vault.seal(value.encode(), fact_context(ctx, customer.id, fact_id)),
        source=source,
        status=status,
        document_id=document_id,
        created_at=ctx.now(),
        confirmed_by=ctx.operator.id if status == "confirmed" else None,
        confirmed_at=ctx.now() if status == "confirmed" else None,
    )
    ctx.db.add(fact)
    return fact


def known_values(ctx: core.Context, customer: Customer) -> dict[str, str]:
    data = person(ctx, customer)
    values = {k: data[k] for k in PROFILE if data[k]}
    values |= {
        f["key"]: f["value"]
        for f in facts(ctx, customer)
        if f["status"] == "confirmed" and f["key"] in REUSABLE
    }
    return values


def router(centre: core.Centre) -> APIRouter:
    api = APIRouter(prefix="/api/v1")
    auth = Depends(core.signed_in(centre))

    def grant(ctx, customer, body: NewConsent) -> Consent:
        if not body.agreed:
            raise HTTPException(400, "Record the customer's agreement first")
        consent = Consent(
            id=core.new_id(),
            centre_id=customer.centre_id,
            customer_id=customer.id,
            mode=body.mode,
            external_ai=body.external_ai,
            purpose="Preparing government service applications",
            notice_version=NOTICE_VERSION,
            method=body.method,
            operator_id=ctx.operator.id,
            granted_at=ctx.now(),
            expires_at=ctx.now() + body.days * core.DAY,
            withdrawn_at=None,
        )
        ctx.db.add(consent)
        ctx.record("consent_granted", customer)
        return consent

    def detail(ctx, customer: Customer) -> dict:
        data = person(ctx, customer)
        return summary(ctx, customer) | {
            "version": customer.version,
            "person": data,
            "consents": [
                {
                    "id": c.id,
                    "mode": c.mode,
                    "external_ai": c.external_ai,
                    "method": c.method,
                    "notice_version": c.notice_version,
                    "granted_at": c.granted_at,
                    "expires_at": c.expires_at,
                    "active": c.withdrawn_at is None and c.expires_at > ctx.now(),
                }
                for c in ctx.rows(
                    Consent, Consent.customer_id == customer.id, order=Consent.granted_at
                )
            ],
        }

    @api.get("/notice")
    def notice():
        return {"version": NOTICE_VERSION} | NOTICE

    @api.post("/customers/search")
    def customers(body: Query, ctx: core.Context = auth):
        found = search(ctx, body.q, body.archived)
        start = (body.page - 1) * 20
        return {"total": len(found), "items": [summary(ctx, c) for c in found[start : start + 20]]}

    @api.post("/customers/duplicates")
    def check(body: Person, ctx: core.Context = auth):
        return duplicates(ctx, body.model_dump())

    @api.post("/customers", status_code=201)
    def register(body: Register, ctx: core.Context = auth):
        if not body.synthetic:
            raise HTTPException(400, "This build stores made-up sample customers only")
        data = body.person.model_dump()
        core.refuse_aadhaar(*data.values())
        if not body.not_duplicate and duplicates(ctx, data):
            raise HTTPException(409, "Possible duplicate. Review it before saving.")
        centre_row = ctx.db.get(CentreRow, ctx.operator.centre_id)
        assert centre_row, "A signed-in operator always belongs to a centre"
        number = centre_row.next_customer
        centre_row.next_customer = number + 1
        customer = Customer(
            id=core.new_id(),
            centre_id=ctx.operator.centre_id,
            number=number,
            created_by=ctx.operator.id,
            created_at=ctx.now(),
            updated_at=ctx.now(),
            status="active",
            data=b"",
            **indexes(ctx, data),
        )
        customer.data = ctx.vault.seal_json(data, context_for(ctx, customer))
        ctx.db.add(customer)
        try:
            ctx.db.flush()
            ctx.record("customer_created", customer)
            grant(ctx, customer, body.consent)
            ctx.db.commit()
        except IntegrityError as error:
            raise HTTPException(409, "That CAN is already linked to a customer") from error
        return detail(ctx, customer)

    @api.get("/customers/{customer_id}")
    def read(customer_id: str, ctx: core.Context = auth):
        return detail(ctx, ctx.get(Customer, customer_id))

    @api.put("/customers/{customer_id}")
    def edit(customer_id: str, body: Edit, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        if body.version != customer.version:
            raise HTTPException(409, "Someone changed this customer. Reopen it.")
        data = body.person.model_dump()
        core.refuse_aadhaar(*data.values())
        old = person(ctx, customer)
        customer.data = ctx.vault.seal_json(data, context_for(ctx, customer))
        for key, value in indexes(ctx, data).items():
            setattr(customer, key, value)
        customer.updated_at = ctx.now()
        action = "can_linked" if data["can"] and data["can"] != old["can"] else "profile_updated"
        try:
            ctx.db.flush()
            ctx.record(action, customer)
            ctx.db.commit()
        except IntegrityError as error:
            raise HTTPException(409, "That CAN is already linked to a customer") from error
        return detail(ctx, customer)

    @api.post("/customers/{customer_id}/archive")
    def archive(customer_id: str, restore: bool = False, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        customer.status = "active" if restore else "archived"
        ctx.record("customer_restored" if restore else "customer_archived", customer)
        ctx.db.commit()
        return detail(ctx, customer)

    @api.post("/customers/{customer_id}/erase", status_code=204)
    def erase(customer_id: str, body: Erase, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        if ctx.operator.role != "owner":
            raise HTTPException(403, "Only the centre owner can erase a customer")
        if body.confirm != customer.public_id:
            raise HTTPException(400, "Type the customer ID to confirm")
        for document in ctx.rows(Document, Document.customer_id == customer.id):
            vault.destroy(ctx, document)
        for application in ctx.rows(Application, Application.customer_id == customer.id):
            vault.clear_prepared(ctx, application.id)
        ctx.audit("customer_erased", customer.id)
        ctx.db.execute(delete(Customer).where(Customer.id == customer.id))
        ctx.db.commit()

    @api.post("/customers/{customer_id}/consents", status_code=201)
    def consent(customer_id: str, body: NewConsent, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        grant(ctx, customer, body)
        ctx.db.commit()
        return detail(ctx, customer)

    @api.post("/customers/{customer_id}/consents/{consent_id}/withdraw")
    def withdraw(customer_id: str, consent_id: str, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        row = ctx.get(Consent, consent_id)
        if row.customer_id != customer.id:
            raise HTTPException(404, "Record not found")
        row.withdrawn_at = ctx.now()
        for document in ctx.rows(Document, Document.consent_id == row.id):
            vault.destroy(ctx, document)
        ctx.record("consent_withdrawn", customer)
        ctx.db.commit()
        return detail(ctx, customer)

    @api.get("/customers/{customer_id}/fields")
    def fields(customer_id: str, ctx: core.Context = auth):
        return facts(ctx, ctx.get(Customer, customer_id))

    @api.post("/customers/{customer_id}/fields", status_code=201)
    def confirm_value(customer_id: str, body: SaveFact, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        add_fact(ctx, customer, body.key, body.value, "operator", "confirmed")
        ctx.record("field_confirmed", customer)
        ctx.db.commit()
        return facts(ctx, customer)

    @api.post("/customers/{customer_id}/fields/{field_id}/{decision}")
    def review(customer_id: str, field_id: str, decision: str, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        fact = ctx.get(Fact, field_id)
        if fact.customer_id != customer.id or decision not in ("confirm", "remove"):
            raise HTTPException(404, "Record not found")
        if decision == "confirm":
            for old in ctx.rows(
                Fact,
                Fact.customer_id == customer.id,
                Fact.key == fact.key,
                Fact.status == "confirmed",
            ):
                old.status = "superseded"
            fact.status = "confirmed"
            fact.confirmed_by, fact.confirmed_at = ctx.operator.id, ctx.now()
            ctx.record("field_confirmed", customer)
        else:
            ctx.db.delete(fact)
            ctx.record("field_removed", customer)
        ctx.db.commit()
        return facts(ctx, customer)

    @api.get("/customers/{customer_id}/timeline")
    def timeline(customer_id: str, ctx: core.Context = auth):
        customer = ctx.get(Customer, customer_id)
        events = ctx.db.scalars(
            select(Event)
            .where(Event.customer_id == customer.id, Event.centre_id == ctx.operator.centre_id)
            .order_by(Event.id.desc())
            .limit(100)
        )
        return [
            {"action": e.action, "application_id": e.application_id, "at": e.at} for e in events
        ]

    return api
