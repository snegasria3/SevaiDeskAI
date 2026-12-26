"""Customer documents: encrypted originals, versions, retention and optional extraction."""

import asyncio
import re
import ssl
from datetime import date
from functools import partial
from io import BytesIO
from urllib.parse import unquote

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from pypdf import PdfReader, PdfWriter
from sarvamai import SarvamAI
from sarvamai.core.request_options import RequestOptions

from ..assistant_api import LocalCalls
from ..prepare import inspect
from . import core, records
from .db import Attachment, Consent, Customer, Document, DocumentVersion
from .db import Field as Fact

MAX_FILE = 5 * 1024 * 1024
MAX_PER_CUSTOMER = 60
TEMPORARY_SECONDS = core.DAY
MEDIA = {"pdf": "application/pdf", "jpg": "image/jpeg", "png": "image/png"}
TYPES = {
    "photo": "Photograph",
    "signature": "Signature",
    "address": "Address proof",
    "ration_card": "Family / ration card",
    "community_certificate": "Community certificate",
    "family": "Relative's community certificate",
    "income_certificate": "Income certificate",
    "birth": "Birth certificate",
    "death": "Death certificate",
    "residence": "Residence proof",
    "marksheet": "SSLC / HSC mark sheet",
    "tc": "Transfer certificate",
    "father_tc": "Father's transfer certificate",
    "mother_tc": "Mother's transfer certificate",
    "degree": "Degree certificate",
    "certificate": "Supporting certificate",
    "employment": "Employment document",
    "salary": "Salary certificate",
    "pan": "PAN card",
    "possession": "Possession evidence",
    "land": "Property / land document",
    "business": "Business document",
    "welfare": "Welfare document",
    "relationship": "Relationship proof",
    "children": "Children's birth certificate or TC",
    "deceased_address": "Address proof of the deceased",
    "police": "Police non-traceable certificate",
    "loss": "Tahsildar loss certificate",
    "damaged": "Damaged certificate",
    "declaration": "Self-declaration",
    "spouse_declaration": "Spouse declaration",
    "form": "Official form",
    "acknowledgement": "Application acknowledgement",
    "other": "Other supporting document",
}
# Signed for one application, so never offered again.
SINGLE_USE = {"signature", "declaration", "spouse_declaration"}
ALSO_ACCEPTS = {
    "address": ("ration_card",),
    "family": ("community_certificate",),
    "certificate": ("community_certificate", "degree", "marksheet", "income_certificate"),
}
# Profile values a document may propose. Nothing sensitive is inferred.
EXTRACT_SCHEMA = (
    '{"type":"object","properties":{'
    '"name":{"type":"string","description":"Holder name exactly as printed"},'
    '"name_ta":{"type":"string","description":"Holder name in Tamil if printed"},'
    '"dob":{"type":"string","description":"Date of birth as YYYY-MM-DD"},'
    '"guardian":{"type":"string","description":"Father, husband or guardian name"},'
    '"mother":{"type":"string","description":"Mother name"}}}'
)
EXTRACT_LIMITS = {"name": 80, "name_ta": 80, "dob": 10, "guardian": 80, "mother": 80}


class PageRange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(max_length=40)
    version: int = Field(ge=1)
    first: int = Field(ge=1, le=100)
    last: int = Field(ge=1, le=100)


class Packet(BaseModel):
    model_config = ConfigDict(extra="forbid")
    files: list[PageRange] = Field(min_length=1, max_length=6)
    confirmed: StrictBool


def assemble(files: list[tuple[bytes, PageRange]]) -> bytes:
    writer = PdfWriter()
    count = 0
    for raw, span in files:
        reader = PdfReader(BytesIO(raw), strict=True)
        if reader.is_encrypted or any(
            k in reader.root_object for k in ("/AcroForm", "/Perms", "/OpenAction", "/AA", "/Names")
        ):
            raise ValueError
        if not span.first <= span.last <= len(reader.pages) <= 100:
            raise ValueError
        count += span.last - span.first + 1
        if count > 30:
            raise ValueError
        for i in range(span.first - 1, span.last):
            page = reader.pages[i]
            if "/Annots" in page or "/AA" in page:
                raise ValueError
            writer.add_page(page)
    out = BytesIO()
    writer.write(out)
    result = out.getvalue()
    if len(result) > MAX_FILE * 3 or inspect(result)["pages"] != count:
        raise ValueError
    return result


class Details(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: str
    issue_date: date | None = None
    expiry_date: date | None = None
    reviewed: bool = False


def accepts(requirement: str) -> tuple[str, ...]:
    return (requirement, *ALSO_ACCEPTS.get(requirement, ()))


def context_for(document: Document, version_id: str) -> str:
    return f"{document.centre_id}:document:{document.id}:{version_id}"


def versions(ctx: core.Context, document: Document) -> list[DocumentVersion]:
    return sorted(
        ctx.db.query(DocumentVersion).filter_by(document_id=document.id), key=lambda v: v.number
    )


def meta(ctx: core.Context, document: Document, version: DocumentVersion) -> dict:
    return ctx.vault.open_json(version.data, context_for(document, version.id) + ":meta")


def clear_prepared(ctx: core.Context, application_id: str) -> None:
    for item in ctx.db.query(Attachment).filter_by(application_id=application_id):
        ctx.vault.remove(item.prepared_key)
        ctx.db.delete(item)
    ctx.db.flush()


def destroy(ctx: core.Context, document: Document) -> None:
    """Remove the files, copies made from them and values read out of them."""
    for item in ctx.db.query(Attachment).filter_by(document_id=document.id):
        ctx.vault.remove(item.prepared_key)
        ctx.db.delete(item)
    for version in versions(ctx, document):
        ctx.vault.remove(version.storage_key)
    for fact in ctx.rows(Fact, Fact.document_id == document.id, Fact.status == "proposed"):
        ctx.db.delete(fact)
    ctx.db.flush()
    ctx.db.delete(document)
    ctx.db.flush()


def purge(ctx: core.Context) -> None:
    """Apply retention to this centre. Runs whenever documents are listed or used."""
    expired = ctx.rows(Document, Document.delete_after <= ctx.now())
    for document in expired:
        ctx.audit("document_expired", document.id)
        destroy(ctx, document)
    if expired:
        ctx.db.commit()


def view(ctx: core.Context, document: Document) -> dict:
    history = versions(ctx, document)
    latest = history[-1]
    info = meta(ctx, document, latest)
    consent = ctx.db.get(Consent, document.consent_id)
    today = date.fromtimestamp(ctx.now()).isoformat()
    return {
        "id": document.id,
        "type": document.type,
        "label": TYPES[document.type],
        "name": info["name"],
        "info": info["info"],
        "version": latest.number,
        "versions": [{"number": v.number, "size": v.size, "at": v.uploaded_at} for v in history],
        "retention": document.retention,
        "delete_after": document.delete_after,
        "stored": latest.storage_key is not None,
        "reviewed": document.reviewed_by is not None,
        "issue_date": document.issue_date,
        "expiry_date": document.expiry_date,
        "expired": bool(document.expiry_date and document.expiry_date < today),
        "external_ai": bool(consent and consent.external_ai),
        "uploaded_at": latest.uploaded_at,
    }


def consent_for(ctx: core.Context, customer: Customer, consent_id: str) -> Consent:
    consent = next((c for c in records.live_consents(ctx, customer) if c.id == consent_id), None)
    if consent is None:
        raise HTTPException(403, "Record a current consent first")
    return consent


def add_version(
    ctx: core.Context, document: Document, data: bytes, info: dict, name: str, number: int
) -> DocumentVersion:
    version_id = core.new_id()
    where = context_for(document, version_id)
    key = None if document.retention == "metadata" else ctx.vault.put(data, where)
    version = DocumentVersion(
        id=version_id,
        document_id=document.id,
        number=number,
        storage_key=key,
        data=ctx.vault.seal_json({"name": name, "info": info}, where + ":meta"),
        # Keyed, so the checksum cannot be used to recognise a known file.
        checksum=ctx.vault.index(data.hex(), "file"),
        size=len(data),
        uploaded_by=ctx.operator.id,
        uploaded_at=ctx.now(),
    )
    ctx.db.add(version)
    ctx.db.flush()
    return version


async def read_body(request: Request) -> bytes:
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_FILE:
            raise HTTPException(413, "File is larger than 5 MB")
        data.extend(chunk)
    return bytes(data)


def clean_name(name: str) -> str:
    name = unquote(name)
    cleaned = re.sub(r"[^\w. ()-]", "_", name.replace("\\", "/").rsplit("/", 1)[-1])[:80]
    core.refuse_aadhaar(cleaned)
    return cleaned or "document"


async def store(
    ctx: core.Context,
    customer: Customer,
    data: bytes,
    kind: str,
    consent_id: str,
    name: str,
    document: Document | None = None,
) -> Document:
    if kind not in TYPES:
        raise HTTPException(422, "Unknown document type")
    if customer.status != "active":
        raise HTTPException(403, "Restore this customer before uploading files")
    if document and document.consent_id != consent_id:
        raise HTTPException(409, "Different retention agreement. Save this as a new file.")
    consent = consent_for(ctx, customer, consent_id)
    try:
        info = await asyncio.to_thread(inspect, data)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    owned = ctx.rows(Document, Document.customer_id == customer.id)
    checksum = ctx.vault.index(data.hex(), "file")
    for other in owned:
        if any(v.checksum == checksum for v in versions(ctx, other)):
            raise HTTPException(409, "This file is already saved for this customer")
    if document is None:
        if len(owned) >= MAX_PER_CUSTOMER:
            raise HTTPException(413, "Remove older documents first")
        document = Document(
            id=core.new_id(),
            centre_id=customer.centre_id,
            customer_id=customer.id,
            consent_id=consent.id,
            type=kind,
            retention=consent.mode,
            delete_after=consent.expires_at
            if consent.mode != "temporary"
            else min(consent.expires_at, ctx.now() + TEMPORARY_SECONDS),
            reviewed_by=None,
            issue_date=None,
            expiry_date=None,
            created_at=ctx.now(),
        )
        ctx.db.add(document)
        ctx.db.flush()
        number, action = 1, "document_uploaded"
    else:
        number, action = versions(ctx, document)[-1].number + 1, "document_replaced"
        document.reviewed_by = None
        document.issue_date = document.expiry_date = None
    add_version(ctx, document, data, info, clean_name(name), number)
    ctx.record(action, customer)
    ctx.db.commit()
    return document


async def extract(sdk: SarvamAI, data: bytes, kind: str, call, delay: float = 2) -> dict:
    options: RequestOptions = {"max_retries": 0}
    started = await call(
        partial(
            sdk.doc_ai.extract,
            file=[(f"document.{kind}", data, MEDIA[kind])],
            schema=EXTRACT_SCHEMA,
            language="en-IN",
            model="sarvam-vision-v1",
            output_format="json",
            request_options=options,
        )
    )
    job = started.job_id
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,160}", job):
        raise ValueError("Invalid provider job")
    for _ in range(8):
        await asyncio.sleep(delay)
        state = await call(partial(sdk.doc_ai.get_status, job_id=job, request_options=options))
        if state.job_id != job:
            raise ValueError("Unrelated response")
        if state.status in {"pending", "running"}:
            continue
        if state.status != "completed":
            raise ValueError("Incomplete result")
        out = await call(partial(sdk.doc_ai.get_results, job_id=job, request_options=options))
        if out.job_id != job or out.status != "completed" or not isinstance(out.result, dict):
            raise ValueError("Incomplete result")
        return {
            key: value.strip()
            for key, value in out.result.items()
            if key in EXTRACT_LIMITS
            and isinstance(value, str)
            and 0 < len(value.strip()) <= EXTRACT_LIMITS[key]
            and not core.has_aadhaar(value)
        }
    raise ValueError("Polling limit reached")


def router(centre: core.Centre, budget: LocalCalls) -> APIRouter:
    api = APIRouter(prefix="/api/v1")
    auth = Depends(core.signed_in(centre))

    def owned(ctx, document_id: str) -> tuple[Document, Customer]:
        purge(ctx)
        document = ctx.get(Document, document_id)
        return document, ctx.get(Customer, document.customer_id)

    @api.post("/customers/{customer_id}/pdf")
    def packet(customer_id: str, body: Packet, ctx: core.Context = auth):
        purge(ctx)
        customer = ctx.get(Customer, customer_id)
        if not body.confirmed or customer.status != "active":
            raise HTTPException(403, "Review the customer and page ranges first")
        files = []
        for span in body.files:
            doc = ctx.get(Document, span.id)
            if doc.customer_id != customer_id:
                raise HTTPException(404, "Record not found")
            consent_for(ctx, customer, doc.consent_id)
            latest = versions(ctx, doc)[-1]
            details = view(ctx, doc)
            if (
                latest.number != span.version
                or not latest.storage_key
                or not doc.reviewed_by
                or doc.type in SINGLE_USE
                or details["expired"]
                or details["info"]["type"] != "pdf"
            ):
                raise HTTPException(409, "Select a current checked PDF")
            files.append((ctx.vault.get(latest.storage_key, context_for(doc, latest.id)), span))
        try:
            result = assemble(files)
        except Exception as exc:
            raise HTTPException(
                422,
                "Check page ranges. Only simple PDFs up to 30 selected pages and 15 MB are supported.",
            ) from exc
        ctx.record("pdf_exported", customer)
        ctx.db.commit()
        return Response(
            result,
            media_type="application/pdf",
            headers={
                "Content-Disposition": 'attachment; filename="review-pages.pdf"',
                "Cache-Control": "no-store",
            },
        )

    @api.get("/document-types")
    def types():
        return TYPES

    @api.get("/customers/{customer_id}/documents")
    def listing(customer_id: str, ctx: core.Context = auth):
        purge(ctx)
        customer = ctx.get(Customer, customer_id)
        found = ctx.rows(
            Document, Document.customer_id == customer.id, order=Document.created_at.desc()
        )
        return [view(ctx, d) for d in found]

    @api.post("/customers/{customer_id}/documents", status_code=201)
    async def upload(
        customer_id: str,
        request: Request,
        type: str,
        consent_id: str,
        ctx: core.Context = auth,
    ):
        customer = ctx.get(Customer, customer_id)
        data = await read_body(request)
        return view(
            ctx,
            await store(
                ctx, customer, data, type, consent_id, request.headers.get("x-file-name", "")
            ),
        )

    @api.post("/documents/{document_id}/replace")
    async def replace(
        document_id: str,
        request: Request,
        consent_id: str,
        ctx: core.Context = auth,
    ):
        document, customer = owned(ctx, document_id)
        data = await read_body(request)
        await store(
            ctx,
            customer,
            data,
            document.type,
            consent_id,
            request.headers.get("x-file-name", ""),
            document,
        )
        return view(ctx, document)

    @api.patch("/documents/{document_id}")
    def details(document_id: str, body: Details, ctx: core.Context = auth):
        document, customer = owned(ctx, document_id)
        if body.type not in TYPES:
            raise HTTPException(422, "Unknown document type")
        document.type = body.type
        document.issue_date = body.issue_date.isoformat() if body.issue_date else None
        document.expiry_date = body.expiry_date.isoformat() if body.expiry_date else None
        document.reviewed_by = ctx.operator.id if body.reviewed else None
        ctx.record("document_reviewed" if body.reviewed else "document_edited", customer)
        ctx.db.commit()
        return view(ctx, document)

    @api.delete("/documents/{document_id}", status_code=204)
    def remove(document_id: str, ctx: core.Context = auth):
        document, customer = owned(ctx, document_id)
        destroy(ctx, document)
        ctx.record("document_deleted", customer)
        ctx.db.commit()

    @api.get("/documents/{document_id}/file")
    def download(document_id: str, number: int = 0, inline: bool = False, ctx: core.Context = auth):
        document, _ = owned(ctx, document_id)
        history = versions(ctx, document)
        version = next((v for v in history if v.number == number), history[-1])
        if version.storage_key is None:
            raise HTTPException(404, "Only the details of this document were kept")
        data = ctx.vault.get(version.storage_key, context_for(document, version.id))
        kind = meta(ctx, document, version)["info"]["type"]
        ctx.audit("document_opened", document.id)
        ctx.db.commit()
        show = "inline" if inline and kind != "pdf" else "attachment"
        return Response(
            data,
            media_type=MEDIA[kind],
            headers={
                "Content-Disposition": f'{show}; filename="{document.type}.{kind}"',
                "Content-Security-Policy": "default-src 'none'; sandbox",
            },
        )

    @api.post("/documents/{document_id}/extract")
    async def read_values(
        document_id: str,
        request: Request,
        reviewed_version: int,
        synthetic: bool = False,
        ctx: core.Context = auth,
    ):
        document, customer = owned(ctx, document_id)
        consent = consent_for(ctx, customer, document.consent_id)
        if customer.status != "active" or not consent.external_ai:
            raise HTTPException(403, "The customer has not agreed to AI reading")
        version = versions(ctx, document)[-1]
        info = meta(ctx, document, version)["info"]
        if (
            not synthetic
            or not document.reviewed_by
            or version.number != reviewed_version
            or info.get("suggested_type") == "marksheet"
        ):
            raise HTTPException(
                403, "Review this version and confirm it is a synthetic, non-sensitive sample first"
            )
        if version.storage_key is None:
            raise HTTPException(404, "No stored file to read")
        if not budget.available(request) or budget.remaining < 10:
            raise HTTPException(403, "Sarvam reading is off. Enter the values by hand.")
        data = ctx.vault.get(version.storage_key, context_for(document, version.id))
        kind = meta(ctx, document, version)["info"]["type"]

        if document.type in {"marksheet", "pan", "signature", "declaration", "spouse_declaration"}:
            raise HTTPException(403, "Sensitive evidence must stay local")
        pages = meta(ctx, document, version)["info"].get("pages", 1)
        if not 1 <= pages <= 5:
            raise HTTPException(422, "Select one to five synthetic pages first")
        first = True

        async def call(fn):
            nonlocal first
            initial, first = first, False
            return await budget.invoke(
                request, fn, "document" if initial else "poll", 5 * pages if initial else 1
            )

        try:
            with httpx.Client(
                verify=ssl.create_default_context(), timeout=15, follow_redirects=False
            ) as client:
                sdk = SarvamAI(
                    api_subscription_key=budget.settings.sarvam_api_key.get_secret_value(),
                    httpx_client=client,
                )
                found = await extract(sdk, data, kind, call)
        except ValueError as error:
            raise HTTPException(502, "Incomplete reading. Enter the values by hand.") from error
        # The document may have been removed while the provider was working.
        original_version = version.id
        ctx.db.rollback()
        document, customer = owned(ctx, document_id)
        if (
            customer.status != "active"
            or not consent_for(ctx, customer, document.consent_id).external_ai
            or versions(ctx, document)[-1].id != original_version
        ):
            raise HTTPException(409, "Source changed. Review the current document.")
        for key, value in found.items():
            records.add_fact(ctx, customer, key, value, "sarvam", "proposed", document.id)
        ctx.record("values_extracted", customer)
        ctx.db.commit()
        return records.facts(ctx, customer)

    return api
