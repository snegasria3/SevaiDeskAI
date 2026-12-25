"""Draft-only synthetic worksheet and verified attachments for training."""

import json
from decimal import Decimal
from io import BytesIO
from urllib.parse import urlsplit
from zipfile import ZIP_DEFLATED, ZipFile

from pypdf import PdfReader
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

from .catalogue import Service
from .studio import combine_records, sample_record


def worksheet(values: dict[str, str], service: Service, photo: bytes) -> bytes:
    output = BytesIO()
    c = Canvas(output, pagesize=A4, invariant=True)
    c.setTitle("SevaiDesk | Synthetic preparation worksheet")
    ink = "#153748"
    teal = "#04665F"

    def line(x: float, y: float, text: str, size: int = 11, bold: bool = False, color: str = ink):
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        c.setFillColor(HexColor(color))
        c.drawString(x, y, text)

    c.setFillColor(HexColor(teal))
    c.rect(0, 708, A4[0], 138, fill=1, stroke=0)
    line(40, 797, "SevaiDesk AI   /   REV-103     +     SYNTHETIC TRAINING", 11, True, "#CDF6EB")
    line(40, 758, "Income preparation worksheet", 24, True, "#FFFFFF")
    line(40, 730, "PREPARATION DRAFT - NOT SUBMITTED", 11, True, "#FFFFFF")
    line(40, 670, "01    REVIEWED SAMPLE FIELDS", 12, True, teal)
    c.drawImage(ImageReader(BytesIO(photo)), 428, 509, 120, 160)
    line(428, 490, "Demo crop only", 10)
    fields = {
        "applicant": ("Applicant name", values["name"]),
        "dob": ("Birth date (DD/MM/YYYY)", values["date"]),
        "monthly": ("Monthly income (INR)", values["monthly"]),
    }
    for i, (key, (label, value)) in enumerate(fields.items()):
        y = 638 - i * 61
        line(40, y, label, 10)
        c.acroForm.textfield(
            name=key,
            value=value,
            tooltip=label,
            x=40,
            y=y - 34,
            width=337,
            height=27,
            fieldFlags="readOnly",
            fontSize=13,
            fillColor=HexColor("#EFF7F6"),
            textColor=HexColor(ink),
            borderWidth=0,
        )
    annual = Decimal(values["monthly"]) * 12
    line(40, 444, f"Illustration only    /    12 equal months = INR {annual:,.2f}", 12, True)
    line(
        40,
        422,
        "Single synthetic income source. No eligibility or total household income determination.",
        10,
    )
    line(40, 379, "02    REVIEW BEFORE ANY HANDOFF", 12, True, teal)
    line(40, 350, "The two sample birth dates differ. The operator selected a value from the")
    line(40, 331, values["source"] + " note, page 1. Both original records are preserved.")
    line(40, 302, "This choice does not correct either record. Check with the issuing authority.")
    line(40, 283, "Check current evidence, file limits and fees in the official workflow.")
    line(40, 240, "03    PUBLIC REFERENCES", 12, True, teal)
    for i, s in enumerate(service.sources[:4]):
        y = 214 - i * 24
        line(
            40,
            y,
            f"{s.authority}    /    {urlsplit(str(s.url)).hostname}    /    {s.retrieved_at}",
            10,
        )
        c.linkURL(str(s.url), (40, y - 3, 520, y + 11), relative=0)
    line(
        40,
        87,
        "SAMPLE ONLY     /     No certificate issued. No official application filed.",
        11,
        True,
        teal,
    )
    line(40, 62, "Print on A4 at 100%. This independent worksheet has no official status.", 10)
    c.save()
    result = output.getvalue()
    doc = PdfReader(BytesIO(result), strict=True)
    actual = doc.get_fields() or {}
    if len(doc.pages) != 1 or any(actual[k].get("/V") != v for k, (_, v) in fields.items()):
        raise ValueError("worksheet verification")
    return result


def package(values: dict[str, str], service: Service, photo: bytes, report: dict) -> bytes:
    records = [sample_record("intake"), sample_record("income")]
    manifest = {
        "status": "synthetic_draft_only",
        "service": service.code,
        "submitted": False,
        "fields": values,
        "sources": [s.model_dump(mode="json") for s in service.sources],
        "review": [
            "Date conflict retained in original evidence",
            "Check current evidence and file limits",
            "No authenticated official correction path verified",
        ],
        "operations": report,
    }
    files = {
        "worksheet.pdf": worksheet(values, service, photo),
        "evidence.pdf": combine_records(records),
        "sample-crop.jpg": photo,
        "manifest.json": json.dumps(manifest, ensure_ascii=False, indent=2).encode(),
    }
    out = BytesIO()
    with ZipFile(out, "w", ZIP_DEFLATED) as z:
        for name, contents in files.items():
            z.writestr(name, contents)
    with ZipFile(BytesIO(out.getvalue())) as check:
        if check.testzip() is not None or set(check.namelist()) != set(files):
            raise ValueError("archive verification")
    return out.getvalue()
