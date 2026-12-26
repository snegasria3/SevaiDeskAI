"""Session-owned application drafts held in memory only. Nothing here is logged or sent out."""

import asyncio
import json
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from html import escape
from io import BytesIO
from secrets import token_urlsafe
from urllib.parse import urlsplit
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from .dge import add_b3
from .prepare import inspect, prepare
from .settings import ROOT, Settings

MAX_FILE = 5 * 1024 * 1024
MAX_JOB = 20 * 1024 * 1024
MAX_ALL = 150 * 1024 * 1024
MONEY = ("agri", "salary", "business", "rent", "others")


class Save(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(ge=1)
    values: dict[str, str] = Field(max_length=80)
    rows: dict[str, list[dict[str, str]]] = Field(max_length=4)


class Confirm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(ge=1)
    confirmed: StrictBool


@dataclass
class Upload:
    requirement: str
    original: bytes
    info: dict
    prepared: bytes | None = None
    extension: str = ""
    notes: list[str] = field(default_factory=list)
    problem: str = ""


@dataclass
class Draft:
    values: dict[str, str] = field(default_factory=dict)
    rows: dict[str, list[dict[str, str]]] = field(default_factory=dict)
    uploads: dict[str, Upload] = field(default_factory=dict)


def load_forms() -> dict[str, dict]:
    forms = {}
    for path in sorted((ROOT / "knowledge" / "forms").glob("*.json")):
        form = json.loads(path.read_text(encoding="utf-8"))
        if form["service"] != path.stem or not form["source"]["url"].startswith("https://"):
            raise ValueError(f"Check the service id and source in {path.name}")
        forms[path.stem] = form
    return forms


def amount(text: str) -> int:
    return int(text) if re.fullmatch(r"[0-9]{1,8}", text or "") else 0


def context(draft: Draft) -> dict[str, str]:
    agri = any(amount(row.get("agri", "")) for row in draft.rows.get("family", []))
    return draft.values | {"has_agri": "Yes" if agri else "No"}


def applies(item: dict, values: dict[str, str]) -> bool:
    when = item.get("when")
    return not when or values.get(when["field"]) == when["equals"]


def check_value(kind: str, text: str) -> str | None:
    if kind == "mobile" and not re.fullmatch(r"[6-9][0-9]{9}", text):
        return "Enter a 10-digit mobile number."
    if kind == "pincode" and not re.fullmatch(r"[1-9][0-9]{5}", text):
        return "Enter a 6-digit PIN code."
    if kind == "email" and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", text):
        return "Enter a valid email address."
    if kind in ("number", "money") and not re.fullmatch(r"[0-9]{1,8}", text):
        return "Use digits only."
    if kind == "date":
        try:
            if datetime.strptime(text, "%Y-%m-%d").date() > date.today():
                return "The date is in the future."
        except ValueError:
            return "Enter a valid date."
    return None


def issues(form: dict, draft: Draft) -> list[dict]:
    found: list[dict] = []
    values = context(draft)

    def add(where: str, label: dict, message: str, blocking: bool = True):
        found.append({"where": where, "label": label, "message": message, "blocking": blocking})

    for section in form["sections"]:
        rows = draft.rows.get(section["key"], []) if section["repeat"] else [draft.values]
        if section["repeat"] and not section.get("optional") and not rows:
            add(section["key"], section["title"], "Add at least one entry.")
        for number, row in enumerate(rows, 1):
            for item in section["fields"]:
                if not applies(item, row | values):
                    continue
                where = section["key"] + "." + item["key"]
                if section["repeat"]:
                    where += f".{number}"
                text = row.get(item["key"], "").strip()
                if not text:
                    if item["required"]:
                        add(where, item["label"], "Required.")
                elif message := check_value(item["type"], text):
                    add(where, item["label"], message)
    if form.get("portal_check"):
        add(
            "portal",
            {"ta": "தளச் சரிபார்ப்பு தேவை", "en": "Portal verification required"},
            form["portal_only"][0]["en"],
        )
    if form["service"] == "tn-rev-201":
        dob = values.get("dob", "")
        if dob and not check_value("date", dob):
            born = datetime.strptime(dob, "%Y-%m-%d").date()
            today = date.today()
            if today.year - born.year - ((today.month, today.day) < (born.month, born.day)) < 60:
                add(
                    "person.dob",
                    {"ta": "வயது", "en": "Age"},
                    "Review the 60+ criterion with the operator.",
                )
        for key in ("destitute", "bpl"):
            if values.get(key) == "No":
                add(
                    "criteria." + key,
                    form["sections"][1]["title"],
                    "Review the published eligibility criteria with the operator.",
                )
        if values.get("members") and amount(values["members"]) != len(
            draft.rows.get("members", [])
        ):
            add(
                "criteria.members",
                form["sections"][2]["title"],
                "Check family count against income rows.",
            )
    if form["service"] == "tn-rev-501" and values.get("whole") == "No":
        add(
            "land.whole",
            form["sections"][0]["title"],
            "Part-field requests need a different service.",
        )
    archive = form.get("archive")
    if archive and values.get("notification", "").strip() == archive["number"]:
        shot = values.get("photo_date", "")
        if shot and not archive["start"] <= shot <= archive["end"]:
            add(
                "exam.photo_date",
                {"en": "Photo date", "ta": "புகைப்பட தேதி"},
                "Photo falls outside the original archived application window.",
            )
        add(
            "exam.notification",
            archive["label"],
            "Archived practice only. No submission. " + archive["url"],
        )
    family = draft.rows.get("family", [])
    count = draft.values.get("family_count", "")
    if count and amount(count) != len(family):
        label = {"en": "Family members", "ta": "குடும்ப உறுப்பினர்கள்"}
        add("family", label, f"{count} stated but {len(family)} added.")
    for spec in form["documents"]:
        if not applies(spec, values):
            continue
        files = [u for u in draft.uploads.values() if u.requirement == spec["key"]]
        if not files:
            if spec["mandatory"]:
                add("doc." + spec["key"], spec["label"], "Mandatory document is missing.")
        for upload in files:
            if upload.prepared is None:
                add("doc." + spec["key"], spec["label"], upload.problem or "Not ready to upload.")
            for warning in upload.info["warnings"]:
                add("doc." + spec["key"], spec["label"], warning, False)
    return found


def income_total(draft: Draft) -> int:
    return 12 * sum(amount(row.get(k, "")) for row in draft.rows.get("family", []) for k in MONEY)


def reports(files: dict[str, bytes], form: dict, draft: Draft, problems: list[dict]):
    # Export applicable values only. Never let a hidden conditional answer leak into the next step.
    fields = {}
    groups = {}
    for section in form["sections"]:

        def visible(row, section=section):
            return {
                f["key"]: row[f["key"]]
                for f in section["fields"]
                if row.get(f["key"]) and applies(f, row | context(draft))
            }

        if section["repeat"]:
            groups[section["key"]] = [visible(row) for row in draft.rows.get(section["key"], [])]
        else:
            fields.update(visible(draft.values))

    def encode(obj):
        return json.dumps(obj, ensure_ascii=False, indent=2).encode()

    files["application.json"] = encode(
        {"service": form["service"], "fields": fields, "rows": groups, "submitted": False}
    )
    files["readiness.json"] = encode(
        {
            "source": form["source"],
            "portal": form["portal"],
            "manual": form["portal_only"],
            "issues": problems,
            "files": [
                {"name": key, **inspect(data)}
                for key, data in files.items()
                if key.endswith((".jpg", ".png", ".pdf"))
            ],
            "operations": [
                {"requirement": u.requirement, "notes": u.notes, "problem": u.problem}
                for u in draft.uploads.values()
            ],
        }
    )


def worksheet(form: dict, title: str, draft: Draft, problems: list[dict]) -> str:
    """Self-contained page. Browsers shape Tamil correctly, so print it from there."""
    values = context(draft)
    blocking = [p for p in problems if p["blocking"]]
    parts = [
        "<!doctype html><meta charset='utf-8'><title>SevaiDesk draft</title><style>"
        "body{font:14px/1.5 'Nirmala UI','Segoe UI',sans-serif;max-width:760px;margin:24px auto;"
        "padding:0 16px;color:#173748}table{border-collapse:collapse;width:100%;margin-bottom:16px}"
        "td,th{border:1px solid #ccd;padding:4px 8px;text-align:left;vertical-align:top}"
        "@page{size:A4;margin:14mm}</style>",
        f"<h1>{escape(title)}</h1><p><b>PREPARATION DRAFT — NOT SUBMITTED.</b> "
        f"{'INCOMPLETE: ' + str(len(blocking)) + ' item(s) open.' if blocking else 'No open items.'}</p>",
    ]
    for section in form["sections"]:
        parts.append(f"<h2>{escape(section['title']['en'])}</h2>")
        if section["repeat"]:
            fields = section["fields"]
            head = "".join(f"<th>{escape(f['label']['en'])}</th>" for f in fields)
            body = "".join(
                "<tr>"
                + "".join(
                    f"<td>{escape(r.get(f['key'], '') if applies(f, r | values) else '')}</td>"
                    for f in fields
                )
                + "</tr>"
                for r in draft.rows.get(section["key"], [])
            )
            parts.append(f"<table><tr>{head}</tr>{body}</table>")
        else:
            body = "".join(
                f"<tr><th>{escape(f['label']['en'])}</th>"
                f"<td>{escape(draft.values.get(f['key'], ''))}</td></tr>"
                for f in section["fields"]
                if applies(f, values)
            )
            parts.append(f"<table>{body}</table>")
    if form["service"] == "tn-rev-103":
        parts.append(f"<p><b>Annual income from the entries: Rs {income_total(draft):,}</b></p>")
    if blocking:
        parts.append("<h2>Open items</h2><ul>")
        parts += [f"<li>{escape(p['label']['en'])}: {escape(p['message'])}</li>" for p in blocking]
        parts.append("</ul>")
    source = form["source"]
    parts.append(
        f"<p>Source: <a href='{escape(source['url'])}'>{escape(source['title'])}</a>, "
        f"pages {escape(source['pages'])}, edition {escape(source['edition'])}, "
        f"checked {escape(source['checked'])}. {escape(form['note']['en'])}</p>"
    )
    return "".join(parts)


class Workspace:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.forms = load_forms()
        self.drafts: dict[str, Draft] = {}
        self.busy = asyncio.Semaphore(2)

    def discard(self, job_id: str) -> None:
        self.drafts.pop(job_id, None)

    def uploads_allowed(self, request: Request) -> bool:
        """Real files only on the operator's own computer, never on a hosted demo."""
        local = {"127.0.0.1", "localhost"}
        return bool(
            self.settings.local_uploads
            and request.client
            and request.client.host in {"127.0.0.1", "::1"}
            and request.url.hostname in local
            and urlsplit(self.settings.permitted_origin).hostname in local
        )


def install_workspace(app: FastAPI, owned, catalogue, store: Workspace) -> None:
    base = "/api/jobs/{job_id}"

    def guard(request: Request, job_id: str, version: int | None = None):
        _, job = owned(request, job_id)
        if job.service_id not in store.forms:
            raise HTTPException(404, "No form for this service")
        if version is not None and version != job.version:
            raise HTTPException(409, "Reopen this job")
        return job, store.forms[job.service_id], store.drafts.setdefault(job_id, Draft())

    def view(request: Request, job, form: dict, draft: Draft) -> dict:
        problems = issues(form, draft)
        return {
            "version": job.version,
            "values": draft.values,
            "rows": draft.rows,
            "uploads_allowed": store.uploads_allowed(request),
            "annual_income": income_total(draft),
            "issues": problems,
            "ready": not any(p["blocking"] for p in problems),
            "documents": [
                {
                    "id": key,
                    "requirement": u.requirement,
                    "info": u.info,
                    "prepared_bytes": len(u.prepared) if u.prepared is not None else None,
                    "notes": u.notes,
                    "problem": u.problem,
                }
                for key, u in draft.uploads.items()
            ],
        }

    @app.get("/api/forms")
    async def forms() -> list[str]:
        return list(store.forms)

    @app.get("/api/forms/{service_id}")
    async def form(service_id: str) -> dict:
        if service_id not in store.forms:
            raise HTTPException(404, "No form for this service")
        return store.forms[service_id]

    @app.get(base + "/draft")
    async def read(job_id: str, request: Request):
        return view(request, *guard(request, job_id))

    @app.put(base + "/draft")
    async def save(job_id: str, body: Save, request: Request):
        job, form, draft = guard(request, job_id, body.version)
        flat = {f["key"] for s in form["sections"] if not s["repeat"] for f in s["fields"]}
        repeat = {
            s["key"]: {f["key"] for f in s["fields"]} for s in form["sections"] if s["repeat"]
        }
        rows = [r for group in body.rows.values() for r in group]
        if (
            not set(body.values) <= flat
            or not set(body.rows) <= set(repeat)
            or any(len(group) > 20 for group in body.rows.values())
            or any(not set(r) <= repeat[k] for k, group in body.rows.items() for r in group)
            or any(len(v) > 300 for r in (body.values, *rows) for v in r.values())
        ):
            raise HTTPException(422, "Unknown or oversized field")
        draft.values, draft.rows = body.values, body.rows
        # A changed name or date invalidates a previously labelled photo.
        for upload in draft.uploads.values():
            spec = next(d for d in form["documents"] if d["key"] == upload.requirement)
            if spec.get("strip"):
                upload.prepared, upload.problem = None, "Details changed. Prepare the photo again."
        job.version += 1
        return view(request, job, form, draft)

    async def make(spec: dict, draft: Draft, upload: Upload) -> None:
        shot = draft.values.get("photo_date", "")
        if re.fullmatch(r"\d{4}-\d\d-\d\d", shot):
            shot = "-".join(reversed(shot.split("-")))
        async with store.busy:
            try:
                result = await asyncio.to_thread(
                    prepare, upload.original, spec, draft.values.get("name", ""), shot
                )
                upload.prepared, upload.extension, upload.notes = result
                upload.problem = ""
            except ValueError as error:
                upload.prepared, upload.notes, upload.problem = None, [], str(error)

    @app.post(base + "/documents")
    async def add(job_id: str, request: Request, version: int, requirement: str, consent: bool):
        job, form, draft = guard(request, job_id, version)
        if not store.uploads_allowed(request):
            raise HTTPException(403, "Uploads work only on the operator's own computer")
        if not consent:
            raise HTTPException(400, "Customer consent is required")
        spec = next((d for d in form["documents"] if d["key"] == requirement), None)
        if not spec:
            raise HTTPException(422, "Unknown document")
        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > MAX_FILE:
                raise HTTPException(413, "File is larger than 5 MB")
            data.extend(chunk)

        def held(drafts):
            return sum(len(u.original) for d in drafts for u in d.uploads.values())

        if (
            held([draft]) + len(data) > MAX_JOB
            or held(store.drafts.values()) + len(data) > MAX_ALL
            or len(draft.uploads) >= 15
        ):
            raise HTTPException(413, "Too many files for this job")
        try:
            info = await asyncio.to_thread(inspect, bytes(data))
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        upload = Upload(requirement, bytes(data), info)
        await make(spec, draft, upload)
        guard(request, job_id, version)
        draft.uploads[token_urlsafe(12)] = upload
        job.version += 1
        return view(request, job, form, draft)

    def find(draft: Draft, document_id: str) -> Upload:
        if document_id not in draft.uploads:
            raise HTTPException(404, "Unknown document")
        return draft.uploads[document_id]

    @app.post(base + "/documents/{document_id}/prepare")
    async def again(job_id: str, document_id: str, version: int, request: Request):
        job, form, draft = guard(request, job_id, version)
        upload = find(draft, document_id)
        spec = next(d for d in form["documents"] if d["key"] == upload.requirement)
        await make(spec, draft, upload)
        job.version += 1
        return view(request, job, form, draft)

    @app.delete(base + "/documents/{document_id}")
    async def remove(job_id: str, document_id: str, version: int, request: Request):
        job, form, draft = guard(request, job_id, version)
        find(draft, document_id)
        del draft.uploads[document_id]
        job.version += 1
        return view(request, job, form, draft)

    @app.get(base + "/documents/{document_id}/file")
    async def download(job_id: str, document_id: str, request: Request, original: bool = False):
        _, _, draft = guard(request, job_id)
        upload = find(draft, document_id)
        data = upload.original if original else upload.prepared
        if data is None:
            raise HTTPException(404, "No prepared file")
        extension = upload.info["type"] if original else upload.extension
        media = {"pdf": "application/pdf", "jpg": "image/jpeg", "png": "image/png"}[extension]
        name = f"{upload.requirement}{'-original' if original else ''}.{extension}"
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'attachment; filename="{name}"'},
        )

    @app.post(base + "/package")
    async def package(job_id: str, body: Confirm, request: Request):
        job, form, draft = guard(request, job_id, body.version)
        if not body.confirmed:
            raise HTTPException(400, "Review the details with the customer first")
        problems = issues(form, draft)
        service = catalogue[job.service_id]
        files: dict[str, bytes] = {
            "worksheet.html": worksheet(
                form, f"{service.code} · {service.name.en}", draft, problems
            ).encode()
        }
        seen: dict[str, int] = {}
        for upload in draft.uploads.values():
            if upload.prepared is None or not any(
                d["key"] == upload.requirement and applies(d, context(draft))
                for d in form["documents"]
            ):
                continue
            seen[upload.requirement] = seen.get(upload.requirement, 0) + 1
            files[f"{upload.requirement}-{seen[upload.requirement]}.{upload.extension}"] = (
                upload.prepared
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
                "files": sorted(files),
            },
            indent=2,
        ).encode()
        out = BytesIO()
        with ZipFile(out, "w", ZIP_DEFLATED) as archive:
            for name, content in files.items():
                archive.writestr(name, content)
        return Response(
            out.getvalue(),
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{job.service_id}-draft.zip"'},
        )
