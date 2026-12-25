"""Process only server-generated, explicitly synthetic demo inputs."""

import re
from dataclasses import dataclass
from datetime import datetime
from functools import lru_cache
from io import BytesIO
from typing import Literal

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas


@dataclass(frozen=True)
class PreparedPhoto:
    data: bytes
    crop: tuple[int, int, int, int]
    clarity: float
    quality: int


@lru_cache(maxsize=2)
def sample_scan(blurred: bool = False) -> bytes:
    sheet = Image.new("RGB", (840, 1040), "white")
    art = ImageDraw.Draw(sheet)
    art.rectangle((120, 120, 719, 919), fill="#c2e8ea")
    art.ellipse((300, 250, 540, 525), fill="#40817d")
    art.ellipse((170, 545, 670, 968), fill="#256764")
    art.rectangle((120, 800, 719, 919), fill="#173b49")
    art.rectangle((0, 920, 839, 1039), fill="white")
    art.text((420, 860), "SAMPLE   /   NOT VALID", fill="white", anchor="mm", font_size=42)
    if blurred:
        sheet = sheet.filter(ImageFilter.GaussianBlur(14))
    out = BytesIO()
    sheet.save(out, "JPEG", quality=97)
    return out.getvalue()


def prepare_scan(data: bytes, max_bytes: int = 20_000) -> PreparedPhoto:
    # These bounds belong to the demo target. No official photo specification is inferred.
    with Image.open(BytesIO(data)) as source:
        if source.format != "JPEG" or source.width * source.height > 4_000_000:
            raise ValueError("format")
        image = ImageOps.exif_transpose(source).convert("RGB")
    gray = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2GRAY)
    clarity = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if clarity < 10 or not 50 < float(gray.mean()) < 240:
        raise ValueError("retake")
    mask = cv2.threshold(gray, 242, 255, cv2.THRESH_BINARY_INV)[1]
    x, y, w, h = cv2.boundingRect(mask)
    if min(x, y, image.width - x - w, image.height - y - h) < 5 or w < 300 or h < 400:
        raise ValueError("framing")
    if abs(w / h - 0.75) > 0.015:
        raise ValueError("aspect")
    crop = (x, y, x + w, y + h)
    target = ImageOps.pad(image.crop(crop), (300, 400), Image.Resampling.LANCZOS, color="white")
    for quality in range(94, 69, -4):
        out = BytesIO()
        target.save(out, "JPEG", quality=quality, optimize=True)
        encoded = out.getvalue()
        if len(encoded) > max_bytes:
            continue
        with Image.open(BytesIO(encoded)) as check:
            check.load()
            if check.size == (300, 400) and check.format == "JPEG":
                return PreparedPhoto(encoded, crop, round(clarity, 2), quality)
    raise ValueError("unsatisfiable")


@lru_cache(maxsize=2)
def sample_record(kind: Literal["intake", "income"]) -> bytes:
    out = BytesIO()
    c = Canvas(out, pagesize=A4, invariant=True, pageCompression=0)
    c.setFillColorRGB(0.02, 0.32, 0.30)
    c.rect(0, 690, A4[0], 160, fill=1, stroke=0)
    c.setFillColorRGB(1, 1, 1)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, 785, "SEVAIDESK    /    SAMPLE    /    NOT VALID")
    c.setFont("Helvetica-Bold", 24)
    c.drawString(50, 730, "Intake note" if kind == "intake" else "Income note")
    c.setFillColorRGB(0.09, 0.2, 0.26)
    c.setFont("Helvetica", 16)
    values = [
        "Name: SAMPLE KAVIN",
        "Birth date: " + ("14/06/2000" if kind == "intake" else "16/06/2000"),
    ]
    if kind == "income":
        values.append("Monthly income INR: 12500")
    for i, line in enumerate(values):
        c.drawString(50, 620 - i * 52, line)
    c.setFont("Helvetica", 11)
    c.drawString(50, 70, "Fictional training data. This document has no official status.")
    c.save()
    return out.getvalue()


def read_record(data: bytes) -> dict[str, str]:
    doc = PdfReader(BytesIO(data), strict=True)
    if doc.is_encrypted or len(doc.pages) != 1 or doc.get_fields():
        raise ValueError("unsupported")
    text = doc.pages[0].extract_text()
    values = {}
    for line in text.splitlines():
        key, sep, value = line.partition(": ")
        if sep and key in {"Name", "Birth date", "Monthly income INR"}:
            if key in values:
                raise ValueError("duplicate")
            if key == "Birth date":
                datetime.strptime(value, "%d/%m/%Y")
            if key == "Monthly income INR" and not re.fullmatch(r"[0-9]{1,7}", value):
                raise ValueError("amount")
            values[key] = value
    return values


def combine_records(records: list[bytes]) -> bytes:
    if not records or len(records) > 10:
        raise ValueError("count")
    writer = PdfWriter()
    expected = []
    for data in records:
        doc = PdfReader(BytesIO(data), strict=True)
        if doc.is_encrypted or doc.get_fields() or "/Perms" in doc.root_object:
            raise ValueError("protected")
        for page in doc.pages:
            if len(expected) >= 20 or "/Annots" in page:
                raise ValueError("unsupported")
            expected.append(page.extract_text())
            writer.add_page(page).compress_content_streams()
    out = BytesIO()
    writer.write(out)
    check = PdfReader(BytesIO(out.getvalue()), strict=True)
    if [p.extract_text() for p in check.pages] != expected:
        raise ValueError("page mismatch")
    return out.getvalue()
