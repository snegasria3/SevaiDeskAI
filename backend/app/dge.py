"""Optional local, exact-edition B3 overlay. Never fetch templates during a job."""

import hashlib
import re
from io import BytesIO

from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas

from .settings import ROOT

PATH = ROOT / "artifacts" / "dge-b3-check.pdf"
DIGEST = "4fc580cc7d70e12ac5b3b521b01d576c6f4f0d30ba889b26a1c7fd9266a460d8"


def add_b3(files: dict[str, bytes], form: dict, values: dict[str, str]) -> dict:
    if (
        form["service"] != "dge-sslc"
        or values.get("class") != "SSLC"
        or values.get("document_type") != "Duplicate Certificate"
    ):
        return {}
    details = {"source": form["paper"], "status": "worksheet_only", "filled": []}
    if not PATH.exists() or PATH.stat().st_size != 371447:
        return details
    template = PATH.read_bytes()
    if hashlib.sha256(template).hexdigest() != DIGEST:
        return details
    reader = PdfReader(BytesIO(template))
    layer = BytesIO()
    canvas = Canvas(layer, pagesize=(595.44, 842.04))
    canvas.setFont("Helvetica-Bold", 11)
    canvas.drawString(
        36, 812, "INCOMPLETE DRAFT | SevaiDesk | Check all entries and complete by hand"
    )
    # Measured on the 1656 by 2339 original at 0.36 PDF points per scan pixel.
    # The English name occupies only one line. Tamil spelling must be checked manually.
    filled = []
    for key, x, y, width in [
        ("name", 800, 691, 620),
        ("mobile", 800, 912, 620),
        ("session", 100, 1510, 105),
        ("year", 211, 1510, 83),
        ("roll", 327, 1510, 242),
    ]:
        value = values.get(key, "").strip()
        if not value or not value.isascii() or not value.isprintable():
            continue
        if key == "mobile" and not re.fullmatch(r"[6-9][0-9]{9}", value):
            continue
        if key == "year" and not re.fullmatch(r"[0-9]{4}", value):
            continue
        if key in ("year", "session") and not (
            re.fullmatch(r"[0-9]{4}", values.get("year", ""))
            and re.fullmatch(r"[a-zA-Z]{3}|0?[1-9]|1[012]", values.get("session", ""))
        ):
            continue
        size = next(
            (n for n in (10, 9, 8) if canvas.stringWidth(value, "Helvetica", n) < width * 0.36),
            None,
        )
        if size:
            canvas.setFont("Helvetica", size)
            canvas.drawString(x * 0.36, 842.04 - y * 0.36, value)
            filled.append(key)
    if not filled:
        return details
    canvas.save()
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    writer.pages[0].merge_page(PdfReader(layer).pages[0])
    result = BytesIO()
    writer.write(result)
    files["B3-incomplete-draft.pdf"] = result.getvalue()
    return details | {"status": "incomplete_manual_review", "filled": filled}
