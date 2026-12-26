"""Saved applications: snapshots, document reuse, readiness, package and history."""

import asyncio
import json
import re
from datetime import date
from io import BytesIO
from secrets import token_urlsafe
from typing import Literal
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy.orm.attributes import flag_modified

from ..catalogue import Service
from ..dge import add_b3
from ..prepare import prepare
from ..workspace import Draft, Upload, applies, context, income_total, issues, reports, worksheet
from . import core, records, vault
from .db import Application, Attachment, Customer, Document, DocumentVersion

EDITABLE = {"draft", "gathering", "waiting_documents", "review_required", "ready"}
MOVES = {
    "ready": {"submitted", "cancelled"},
    "submitted": {"completed", "cancelled"},
    "completed": {"archived"},
    "cancelled": {"archived"},
    **{s: {"cancelled"} for s in ("draft", "gathering", "waiting_documents", "review_required")},
}


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid")
    service_id: str = Field(max_length=32)


class Save(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int
    values: dict[str, str] = Field(max_length=80)
    rows: dict[str, list[dict[str, str]]] = Field(max_length=4)


class Confirm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int
    confirmed: StrictBool


class Transfer(Confirm):
    include_service: StrictBool = False
    include_dob: StrictBool = False


class Reuse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int
    document_id: str = Field(max_length=40)
    requirement: str = Field(max_length=32)


class Remember(BaseModel):
    model_config = ConfigDict(extra="forbid")
    keys: list[str] = Field(min_length=1, max_length=40)


class Move(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int
    status: Literal["submitted", "completed", "cancelled", "archived"]
    reference: str = Field("", max_length=60)
    confirmed: StrictBool


class Applications:
    """Operations shared by the routes and the agent tools."""

    def __init__(self, forms: dict[str, dict], catalogue: dict[str, Service]):
        self.forms = forms
        self.catalogue = catalogue
        self.busy = asyncio.Semaphore(2)

    def where(self, ctx, application: Application) -> str:
        return f"{ctx.operator.centre_id}:application:{application.id}"

    def data(self, ctx, application) -> dict:
        return ctx.vault.open_json(application.data, self.where(ctx, application))

    def write(self, ctx, application, data: dict) -> None:
        application.data = ctx.vault.seal_json(data, self.where(ctx, application))

    def load(self, ctx, application_id: str, version: int | None = None, edit=False):
        vault.purge(ctx)
        application = ctx.get(Application, application_id)
        if version is not None and version != application.version:
            raise HTTPException(409, "Someone changed this application. Reopen it.")
        if edit and application.status not in EDITABLE:
            raise HTTPException(409, "This application is closed and kept as history")
        if edit:
            self.authorize(ctx, application)
        return application, self.forms[application.service_id]

    def authorize(self, ctx, application):
        customer = ctx.get(Customer, application.customer_id)
        if customer.status != "active" or not records.live_consents(ctx, customer):
            raise HTTPException(403, "Active customer and current consent required")
        return customer

    def stale(self, ctx, item, document):
        if (
            document.expiry_date
            and document.expiry_date < date.fromtimestamp(ctx.now()).isoformat()
        ):
            return "expired"
        if vault.versions(ctx, document)[
            -1
        ].id != item.version_id or document.type not in vault.accepts(item.requirement):
            return "requires_review"
        return None

    def attachments(self, ctx, application) -> list[Attachment]:
        return ctx.db.query(Attachment).filter_by(application_id=application.id).all()

    def attachment(self, ctx, application, key: str) -> Attachment:
        item = ctx.db.get(Attachment, key)
        if item is None or item.application_id != application.id:
            raise HTTPException(404, "Unknown document")
        return item

    def draft(self, ctx, application) -> Draft:
        data = self.data(ctx, application)
        uploads = {}
        for item in self.attachments(ctx, application):
            document = ctx.get(Document, item.document_id)
            version = ctx.db.get(DocumentVersion, item.version_id)
            stale = self.stale(ctx, item, document)
            uploads[item.id] = Upload(
                item.requirement,
                b"",
                vault.meta(ctx, document, version)["info"],
                prepared=b"" if item.prepared_key and not stale else None,
                extension=item.extension,
                notes=item.notes.split("\n") if item.notes else [],
                problem="Remove and review this file again: " + stale if stale else item.problem,
            )
        return Draft(data["values"], data["rows"], uploads)

    def view(self, ctx, application, form: dict) -> dict:
        draft = self.draft(ctx, application)
        problems = issues(form, draft)
        sizes = {a.id: a.prepared_size for a in self.attachments(ctx, application)}
        return {
            "id": application.id,
            "version": application.version,
            "status": application.status,
            "service_id": application.service_id,
            "customer_id": application.customer_id,
            "reference": self.data(ctx, application).get("reference", ""),
            "values": draft.values,
            "rows": draft.rows,
            "uploads_allowed": application.status in EDITABLE,
            "annual_income": income_total(draft),
            "issues": problems,
            "ready": not any(p["blocking"] for p in problems),
            "documents": [
                {
                    "id": key,
                    "requirement": u.requirement,
                    "info": u.info,
                    "prepared_bytes": sizes[key] if u.prepared is not None else None,
                    "notes": u.notes,
                    "problem": u.problem,
                }
                for key, u in draft.uploads.items()
            ],
        }

    def touch(self, ctx, application) -> None:
        """Recompute the open state and advance the version."""
        ctx.db.flush()
        if application.status in EDITABLE:
            problems = [
                p
                for p in issues(self.forms[application.service_id], self.draft(ctx, application))
                if p["blocking"]
            ]
            if not problems:
                application.status = "ready"
            elif all(p["where"].startswith("doc.") for p in problems):
                application.status = "waiting_documents"
            else:
                application.status = "gathering"
        application.updated_at = ctx.now()
        flag_modified(application, "updated_at")

    def start(self, ctx, customer: Customer, service_id: str) -> Application:
        if service_id not in self.forms:
            raise HTTPException(404, "No configured form for this service")
        if customer.status != "active":
            raise HTTPException(409, "Restore this customer first")
        if not records.live_consents(ctx, customer):
            raise HTTPException(403, "Record a current consent first")
        form = self.forms[service_id]
        known = records.known_values(ctx, customer)
        fields = {f["key"] for s in form["sections"] if not s["repeat"] for f in s["fields"]}
        application = Application(
            id=core.new_id(),
            centre_id=ctx.operator.centre_id,
            customer_id=customer.id,
            service_id=service_id,
            operator_id=ctx.operator.id,
            status="draft",
            form_edition=form["source"]["edition"],
            data=b"",
            created_at=ctx.now(),
            updated_at=ctx.now(),
        )
        if service_id == "tn-rev-501":
            # A parcel address must never be inferred from a residence.
            known.pop("permanent_address", None)
        values = {k: v for k, v in known.items() if k in fields}
        self.write(ctx, application, {"values": values, "rows": {}, "reference": ""})
        ctx.db.add(application)
        ctx.record("application_created", customer, application.id)
        ctx.db.flush()
        return application

    def candidate_state(self, ctx, customer, document: Document, requirement: str) -> str:
        info = vault.view(ctx, document)
        active = {c.id for c in records.live_consents(ctx, customer)}
        if info["expired"]:
            return "expired"
        if requirement in vault.SINGLE_USE or not info["stored"]:
            return "missing"
        if document.retention != "retain" or document.consent_id not in active:
            return "consent_required"
        if not info["reviewed"]:
            return "requires_review"
        if info["info"]["warnings"]:
            return "quality_issue"
        return "available"

    def readiness(self, ctx, application) -> dict:
        form = self.forms[application.service_id]
        customer = ctx.get(Customer, application.customer_id)
        draft = self.draft(ctx, application)
        values = context(draft)
        stored = ctx.rows(
            Document, Document.customer_id == customer.id, order=Document.created_at.desc()
        )
        attached = self.attachments(ctx, application)
        order = ["available", "requires_review", "quality_issue", "consent_required", "expired"]
        documents = []
        for spec in form["documents"]:
            if not applies(spec, values):
                continue
            row = {
                "requirement": spec["key"],
                "label": spec["label"],
                "mandatory": spec["mandatory"],
                "status": "missing",
                "document_id": None,
            }
            mine = [a for a in attached if a.requirement == spec["key"]]
            if mine:
                item = mine[-1]
                document = ctx.get(Document, item.document_id)
                row["document_id"] = document.id
                row["status"] = self.stale(ctx, item, document) or (
                    "quality_issue"
                    if not item.prepared_key
                    else "operator_confirmed"
                    if document.reviewed_by
                    else "prepared"
                )
            else:
                found = [
                    (self.candidate_state(ctx, customer, d, spec["key"]), d)
                    for d in stored
                    if d.type in vault.accepts(spec["key"])
                ]
                found = [(s, d) for s, d in found if s in order]
                if found:
                    state, document = min(found, key=lambda pair: order.index(pair[0]))
                    row["status"], row["document_id"] = state, document.id
            documents.append(row)
        profile = records.known_values(ctx, customer)
        differs = [
            {"key": k, "application": v, "profile": profile[k]}
            for k, v in draft.values.items()
            if k in profile and v and v.casefold() != profile[k].casefold()
        ]
        problems = [p for p in issues(form, draft) if p["blocking"]]
        return {
            "documents": documents,
            "missing_fields": [p for p in problems if not p["where"].startswith("doc.")],
            "differs_from_profile": differs,
            "source": form["source"],
            "note": form["note"],
        }

    async def make(self, ctx, application, item: Attachment) -> None:
        form = self.forms[application.service_id]
        spec = next(d for d in form["documents"] if d["key"] == item.requirement)
        document = ctx.get(Document, item.document_id)
        version = ctx.db.get(DocumentVersion, item.version_id)
        if version.storage_key is None:
            raise HTTPException(409, "Only the details of this document were kept")
        values = self.data(ctx, application)["values"]
        shot = values.get("photo_date", "")
        if re.fullmatch(r"\d{4}-\d\d-\d\d", shot):
            shot = "-".join(reversed(shot.split("-")))
        original = ctx.vault.get(version.storage_key, vault.context_for(document, version.id))
        ctx.vault.remove(item.prepared_key)
        item.prepared_key, item.prepared_size, item.notes, item.problem = None, None, "", ""
        async with self.busy:
            try:
                data, extension, notes = await asyncio.to_thread(
                    prepare, original, spec, values.get("name", ""), shot
                )
            except ValueError as error:
                item.problem = str(error)[:300]
                return
        item.prepared_key = ctx.vault.put(data, self.prepared_context(ctx, item))
        item.prepared_size, item.extension = len(data), extension
        item.notes = "\n".join(notes)[:600]

    def prepared_context(self, ctx, item: Attachment) -> str:
        return f"{ctx.operator.centre_id}:prepared:{item.id}"

    async def attach(self, ctx, application, document: Document, requirement: str) -> None:
        form = self.forms[application.service_id]
        if not any(d["key"] == requirement for d in form["documents"]):
            raise HTTPException(422, "Unknown document")
        item = (
            ctx.db.query(Attachment)
            .filter_by(
                application_id=application.id, requirement=requirement, document_id=document.id
            )
            .first()
        )
        if item is None:
            item = Attachment(
                id=core.new_id(),
                application_id=application.id,
                document_id=document.id,
                version_id=vault.versions(ctx, document)[-1].id,
                requirement=requirement,
                extension="",
                notes="",
                problem="",
            )
            ctx.db.add(item)
        await self.make(ctx, application, item)

    def history(self, ctx, customer_id: str | None = None) -> list[dict]:
        where = [Application.customer_id == customer_id] if customer_id else []
        rows = ctx.rows(Application, *where, order=Application.updated_at.desc())
        out = []
        for row in rows[:100]:
            customer = ctx.get(Customer, row.customer_id)
            service = self.catalogue[row.service_id]
            out.append(
                {
                    "id": row.id,
                    "customer_id": customer.id,
                    "public_id": customer.public_id,
                    "service_id": row.service_id,
                    "code": service.code,
                    "name": service.name.model_dump(),
                    "status": row.status,
                    "version": row.version,
                    "updated_at": row.updated_at,
                }
            )
        return out


def router(centre: core.Centre, apps: Applications) -> APIRouter:
    api = APIRouter(prefix="/api/v1")
    auth = Depends(core.signed_in(centre))
    base = "/applications/{application_id}"

    @api.get("/customers/{customer_id}/applications")
    def for_customer(customer_id: str, ctx: core.Context = auth):
        return apps.history(ctx, ctx.get(Customer, customer_id).id)

    @api.post("/customers/{customer_id}/applications", status_code=201)
    def start(customer_id: str, body: Start, ctx: core.Context = auth):
        application = apps.start(ctx, ctx.get(Customer, customer_id), body.service_id)
        ctx.db.commit()
        return apps.view(ctx, application, apps.forms[application.service_id])

    @api.get("/applications")
    def all_applications(ctx: core.Context = auth):
        return apps.history(ctx)

    @api.get("/dashboard")
    def dashboard(ctx: core.Context = auth):
        vault.purge(ctx)
        history = apps.history(ctx)
        return {
            "customers": len(ctx.rows(Customer, Customer.status == "active")),
            "documents": len(ctx.rows(Document)),
            "open": sum(h["status"] in EDITABLE for h in history),
            "ready": sum(h["status"] == "ready" for h in history),
            "recent": history[:8],
        }

    @api.get(base + "/draft")
    def read(application_id: str, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id)
        return apps.view(ctx, application, form)

    @api.get(base + "/readiness")
    def readiness(application_id: str, ctx: core.Context = auth):
        application, _ = apps.load(ctx, application_id)
        return apps.readiness(ctx, application)

    @api.put(base + "/draft")
    async def save(application_id: str, body: Save, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id, body.version, edit=True)
        flat = {f["key"] for s in form["sections"] if not s["repeat"] for f in s["fields"]}
        repeat = {
            s["key"]: {f["key"] for f in s["fields"]} for s in form["sections"] if s["repeat"]
        }
        rows = [r for group in body.rows.values() for r in group]
        texts = [v for r in (body.values, *rows) for v in r.values()]
        if (
            not set(body.values) <= flat
            or not set(body.rows) <= set(repeat)
            or any(len(group) > 20 for group in body.rows.values())
            or any(not set(r) <= repeat[k] for k, group in body.rows.items() for r in group)
            or any(len(v) > 300 for v in texts)
        ):
            raise HTTPException(422, "Unknown or oversized field")
        core.refuse_aadhaar(*texts)
        data = apps.data(ctx, application)
        apps.write(ctx, application, data | {"values": body.values, "rows": body.rows})
        # A labelled photo carries the old name and date, so it is made again.
        for item in apps.attachments(ctx, application):
            spec = next(d for d in form["documents"] if d["key"] == item.requirement)
            if spec.get("strip"):
                await apps.make(ctx, application, item)
        apps.touch(ctx, application)
        ctx.record("draft_saved", ctx.get(Customer, application.customer_id), application.id)
        ctx.db.commit()
        return apps.view(ctx, application, form)

    @api.post(base + "/documents")
    async def upload(
        application_id: str,
        request: Request,
        version: int,
        requirement: str,
        consent: bool,
        ctx: core.Context = auth,
    ):
        application, form = apps.load(ctx, application_id, version, edit=True)
        customer = ctx.get(Customer, application.customer_id)
        consents = records.live_consents(ctx, customer)
        if not consent or not consents:
            raise HTTPException(403, "Record the customer's consent first")
        if requirement not in vault.TYPES:
            raise HTTPException(422, "Unknown document")
        data = await vault.read_body(request)
        if not any(d["key"] == requirement for d in form["documents"]):
            raise HTTPException(422, "Unknown requirement")
        if consents[-1].mode == "metadata":
            raise HTTPException(409, "The customer chose not to keep files. Use the quick job.")
        # Let store reject duplicates. Existing files must go through reviewed reuse.
        document = await vault.store(ctx, customer, data, requirement, consents[-1].id, requirement)
        await apps.attach(ctx, application, document, requirement)
        apps.touch(ctx, application)
        ctx.record("file_prepared", customer, application.id)
        ctx.db.commit()
        return apps.view(ctx, application, form)

    @api.post(base + "/reuse")
    async def reuse(application_id: str, body: Reuse, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id, body.version, edit=True)
        document = ctx.get(Document, body.document_id)
        customer = ctx.get(Customer, application.customer_id)
        if document.customer_id != customer.id or document.type not in vault.accepts(
            body.requirement
        ):
            raise HTTPException(404, "Record not found")
        if apps.candidate_state(ctx, customer, document, body.requirement) not in (
            "available",
            "quality_issue",
        ):
            raise HTTPException(409, "Review the document and its consent before reusing it")
        await apps.attach(ctx, application, document, body.requirement)
        apps.touch(ctx, application)
        ctx.record("document_reused", customer, application.id)
        ctx.db.commit()
        return apps.view(ctx, application, form)

    @api.post(base + "/documents/{item_id}/prepare")
    async def again(application_id: str, item_id: str, version: int, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id, version, edit=True)
        await apps.make(ctx, application, apps.attachment(ctx, application, item_id))
        apps.touch(ctx, application)
        ctx.db.commit()
        return apps.view(ctx, application, form)

    @api.delete(base + "/documents/{item_id}")
    def detach(application_id: str, item_id: str, version: int, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id, version, edit=True)
        item = apps.attachment(ctx, application, item_id)
        ctx.vault.remove(item.prepared_key)
        ctx.db.delete(item)
        apps.touch(ctx, application)
        ctx.db.commit()
        return apps.view(ctx, application, form)

    @api.get(base + "/documents/{item_id}/file")
    def prepared(application_id: str, item_id: str, ctx: core.Context = auth):
        application, _ = apps.load(ctx, application_id)
        item = apps.attachment(ctx, application, item_id)
        apps.authorize(ctx, application)
        if apps.stale(ctx, item, ctx.get(Document, item.document_id)):
            raise HTTPException(409, "Remove the expired or changed attachment and review again")
        if not item.prepared_key:
            raise HTTPException(404, "No prepared file")
        data = ctx.vault.get(item.prepared_key, apps.prepared_context(ctx, item))
        return Response(
            data,
            media_type=vault.MEDIA[item.extension],
            headers={
                "Content-Disposition": f'attachment; filename="{item.requirement}.{item.extension}"'
            },
        )

    @api.post(base + "/remember")
    def remember(application_id: str, body: Remember, ctx: core.Context = auth):
        application, _ = apps.load(ctx, application_id)
        customer = ctx.get(Customer, application.customer_id)
        apps.authorize(ctx, application)
        values = apps.data(ctx, application)["values"]
        known = records.known_values(ctx, customer)
        for key in set(body.keys) & records.REUSABLE:
            value = values.get(key, "").strip()
            if value and known.get(key, "").casefold() != value.casefold():
                # A different value waits for review instead of replacing the confirmed one.
                status = "proposed" if key in known else "confirmed"
                records.add_fact(ctx, customer, key, value, "application", status)
        ctx.record("fields_saved", customer, application.id)
        ctx.db.commit()
        return records.facts(ctx, customer)

    @api.post(base + "/handoff")
    def handoff(application_id: str, body: Transfer, ctx: core.Context = auth):
        application, _ = apps.load(ctx, application_id, body.version, edit=True)
        customer = ctx.get(Customer, application.customer_id)
        sample = "SAMPLE KAVIN"
        if (
            not body.confirmed
            or application.service_id
            not in {"tn-rev-103", "tnpsc", "tn-rev-201", "tn-rev-501", "tn-emp-503", "dge-sslc"}
            or apps.data(ctx, application)["values"].get("name", "").upper() != sample
            or records.person(ctx, customer)["name"].upper() != sample
        ):
            raise HTTPException(403, "Only the reviewed synthetic training name is permitted")
        fields = {"applicant_name": sample}
        if body.include_service:
            fields["service"] = application.service_id
        if body.include_dob:
            if (
                apps.data(ctx, application)["values"].get("dob") != "2000-01-02"
                or records.person(ctx, customer).get("dob") != "2000-01-02"
            ):
                raise HTTPException(403, "Only the confirmed training date is allowed")
            fields["dob"] = "2000-01-02"
        # Never send a persistent record identifier or any other customer value.
        expires = min(
            ctx.now() + 300,
            ctx.login.expires_at,
            max(c.expires_at for c in records.live_consents(ctx, customer)),
        )
        ctx.record("training_transfer_issued", customer, application.id)
        ctx.db.commit()
        return {
            "v": 1,
            "type": "SET_JOB",
            "job_id": token_urlsafe(24),
            "nonce": token_urlsafe(24),
            "job_version": application.version,
            "service_id": application.service_id,
            "target_origin": "http://127.0.0.1:4174",
            "expires_at": int(expires * 1000),
            "confirmed_fields": fields,
        }

    def check_export(ctx, application):
        apps.authorize(ctx, application)
        for item in apps.attachments(ctx, application):
            if apps.stale(ctx, item, ctx.get(Document, item.document_id)):
                raise HTTPException(409, "Remove expired or changed attachments and review again")

    @api.post(base + "/package")
    def package(application_id: str, body: Confirm, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id, body.version)
        if not body.confirmed:
            raise HTTPException(400, "Review the details with the customer first")
        check_export(ctx, application)
        draft = apps.draft(ctx, application)
        problems = issues(form, draft)
        service = apps.catalogue[application.service_id]
        title = f"{service.code} · {service.name.en}"
        files = {"worksheet.html": worksheet(form, title, draft, problems).encode()}
        for number, item in enumerate(apps.attachments(ctx, application), 1):
            if item.prepared_key and any(
                d["key"] == item.requirement and applies(d, context(draft))
                for d in form["documents"]
            ):
                files[f"{item.requirement}-{number}.{item.extension}"] = ctx.vault.get(
                    item.prepared_key, apps.prepared_context(ctx, item)
                )
        open_items = [p["where"] for p in problems if p["blocking"]]
        paper = add_b3(files, form, draft.values)
        if paper:
            open_items.append("B3.manual_review")
        reports(files, form, draft, problems)
        files["manifest.json"] = json.dumps(
            {
                "status": "draft_incomplete" if open_items else "ready_for_portal_review",
                "submitted": False,
                "paper": paper,
                "service": service.code,
                "source": form["source"],
                "open_items": open_items,
                "prepared_on": date.fromtimestamp(ctx.now()).isoformat(),
                "files": sorted(files),
            },
            indent=2,
        ).encode()
        out = BytesIO()
        with ZipFile(out, "w", ZIP_DEFLATED) as archive:
            for name, content in files.items():
                archive.writestr(name, content)
        ctx.record("package_downloaded", ctx.get(Customer, application.customer_id), application.id)
        ctx.db.commit()
        return Response(
            out.getvalue(),
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{application.service_id}-draft.zip"'
            },
        )

    @api.post(base + "/status")
    def move(application_id: str, body: Move, ctx: core.Context = auth):
        application, form = apps.load(ctx, application_id, body.version)
        if not body.confirmed or body.status not in MOVES.get(application.status, set()):
            raise HTTPException(409, "That step is not allowed from here")
        if body.status == "submitted":
            if (
                apps.data(ctx, application)["values"].get("notification") == "07/2025"
                and application.service_id == "tnpsc"
            ):
                raise HTTPException(409, "Archived training cycle only")
            check_export(ctx, application)
            if not apps.view(ctx, application, form)["ready"]:
                raise HTTPException(409, "Review missing items before recording submission")
        core.refuse_aadhaar(body.reference)
        if body.reference:
            data = apps.data(ctx, application)
            apps.write(ctx, application, data | {"reference": body.reference})
        application.status = body.status
        apps.touch(ctx, application)
        customer = ctx.get(Customer, application.customer_id)
        ctx.record("status_" + body.status, customer, application.id)
        if body.status in ("completed", "cancelled"):
            # Files agreed for this application only are removed when it ends.
            for item in apps.attachments(ctx, application):
                document = ctx.get(Document, item.document_id)
                others = ctx.db.query(Attachment).filter(
                    Attachment.document_id == document.id,
                    Attachment.application_id != application.id,
                )
                if document.retention == "temporary" and not others.count():
                    vault.destroy(ctx, document)
        ctx.db.commit()
        return apps.view(ctx, application, form)

    @api.delete(base, status_code=204)
    def delete(application_id: str, ctx: core.Context = auth):
        application, _ = apps.load(ctx, application_id)
        if application.status in ("submitted", "completed"):
            raise HTTPException(409, "Archive a submitted application instead of deleting it")
        customer = ctx.get(Customer, application.customer_id)
        vault.clear_prepared(ctx, application.id)
        ctx.record("application_deleted", customer)
        ctx.db.delete(application)
        ctx.db.commit()

    return api
