"""Deterministic file preparation. Originals are never changed and files are never padded."""

from io import BytesIO

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from pypdf import PdfReader, PdfWriter

MAX_PIXELS = 25_000_000


def kind_of(data: bytes) -> str:
    if data[:5] == b"%PDF-":
        return "pdf"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    raise ValueError("Only PDF, JPG and PNG files are accepted.")


def _open(data: bytes) -> Image.Image:
    try:
        with Image.open(BytesIO(data)) as source:
            if source.width * source.height > MAX_PIXELS:
                raise ValueError("Image is too large. Scan it at a lower resolution.")
            image = ImageOps.exif_transpose(source)
            if image.mode in ("RGBA", "LA", "P"):
                image = image.convert("RGBA")
                flat = Image.new("RGB", image.size, "white")
                flat.paste(image, mask=image.getchannel("A"))
                return flat
            return image.convert("RGB")
    except (OSError, Image.DecompressionBombError) as error:
        raise ValueError("The image could not be read.") from error


def _jpeg(image: Image.Image, quality: int) -> bytes:
    out = BytesIO()
    image.save(out, "JPEG", quality=quality, subsampling=0 if quality > 94 else 2)
    return out.getvalue()


def _clarity(image: Image.Image) -> float:
    gray = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def inspect(data: bytes) -> dict:
    kind = kind_of(data)
    info: dict = {"type": kind, "bytes": len(data), "warnings": []}
    if kind == "pdf":
        try:
            doc = PdfReader(BytesIO(data))
            if doc.is_encrypted:
                raise ValueError("Password-protected PDFs are not accepted.")
            info["pages"] = len(doc.pages)
            if not info["pages"]:
                raise ValueError("PDF has no pages.")
            if info["pages"] <= 5 and len(data) < 250000:
                # Local hints only. Discard extracted text and abstain on ambiguous records.
                try:
                    text = " ".join(
                        (p.extract_text() or "")[:1200].casefold() for p in doc.pages[:2]
                    )
                    hints = [
                        key
                        for key, terms in {
                            "salary": ["salary certificate", "சம்பளச் சான்று"],
                            "income_certificate": ["income certificate", "வருமானச் சான்றிதழ்"],
                            "marksheet": ["statement of marks", "mark sheet", "மதிப்பெண் பட்டியல்"],
                            "community_certificate": ["community certificate", "சாதிச் சான்றிதழ்"],
                        }.items()
                        if any(term in text for term in terms)
                    ]
                    if len(hints) == 1:
                        info["suggested_type"] = hints[0]
                except Exception:
                    pass
        except ValueError:
            raise
        except Exception as error:
            raise ValueError("The PDF could not be read.") from error
    else:
        image = _open(data)
        info["width"], info["height"] = image.size
        if image.width > 0 and image.height > 0 and 0.68 < image.width / image.height < 0.86:
            info["suggested_type"] = "photo"
        if _clarity(image) < 40:
            info["warnings"].append("This may be blurred. Check it and retake if needed.")
    return info


def _label(image: Image.Image, spec: dict, name: str, date: str) -> Image.Image:
    """Official layout: portrait on top, applicant name and photo date underneath."""
    width, height, strip = spec["width"], spec["height"], spec["strip"]
    sheet = Image.new("RGB", (width, height), "white")
    sheet.paste(ImageOps.fit(image, (width, height - strip), Image.Resampling.LANCZOS), (0, 0))
    art = ImageDraw.Draw(sheet)
    for row, text in enumerate((name.upper(), date)):
        size = 15
        while size > 7 and art.textlength(text, font=ImageFont.load_default(size)) > width - 6:
            size -= 1
        if art.textlength(text, font=ImageFont.load_default(size)) > width - 6:
            raise ValueError("Name is too wide for this strip. Review manually.")
        art.text(
            (width / 2, height - strip + 16 + row * 22),
            text,
            fill="black",
            anchor="mm",
            font=ImageFont.load_default(size),
        )
    return sheet


def _fit_pdf(data: bytes, limit: int) -> tuple[bytes, list[str]]:
    if len(data) <= limit:
        return data, ["Already within the size limit; kept unchanged."]
    doc = PdfReader(BytesIO(data))
    if doc.get_fields() or "/Perms" in doc.root_object:
        raise ValueError("This PDF has a form or signature, so it is not rewritten.")
    writer = PdfWriter()
    for page in doc.pages:
        writer.add_page(page).compress_content_streams()
    writer.compress_identical_objects()
    out = BytesIO()
    writer.write(out)
    result = out.getvalue()
    if len(result) > limit:
        raise ValueError(
            "Still too large after lossless compression. Rescan at a lower resolution."
        )
    return result, ["Compressed without loss."]


def _prepare(
    data: bytes, spec: dict, name: str = "", date: str = ""
) -> tuple[bytes, str, list[str]]:
    """Return (bytes, extension, notes) meeting the spec, or raise ValueError saying why not."""
    kind = kind_of(data)
    limit = spec["max_kb"] * 1024 if spec.get("max_kb") else None
    floor = spec.get("min_kb", 0) * 1024
    if kind == "pdf":
        if spec["kind"] != "document":
            raise ValueError("Upload the photo or signature as a JPG or PNG image.")
        if limit is None:
            return data, "pdf", ["No published size limit; kept unchanged."]
        result, notes = _fit_pdf(data, limit)
        return result, "pdf", notes
    if limit is None:
        return data, kind, ["No published size limit; kept unchanged."]
    image = _open(data)
    notes: list[str] = []
    if "width" not in spec and len(data) <= limit:
        return data, kind, ["Already within the size limit; kept unchanged."]
    if "width" in spec:
        size = (spec["width"], spec["height"])
        if image.width < size[0] or image.height < size[1]:
            raise ValueError("Resolution is too low. Scan or photograph it again.")
        if spec.get("strip"):
            if not name.strip() or not date.strip() or not name.isascii():
                raise ValueError("Enter the name in English letters and the photo date first.")
            image = _label(image, spec, name.strip(), date.strip())
            notes.append("Cropped to shape and added the name and date strip.")
        else:
            if spec["kind"] == "signature":
                image = ImageOps.pad(image, size, Image.Resampling.LANCZOS, color="white")
                notes.append("Preserved the full signature. Check the surrounding margin.")
            else:
                image = ImageOps.fit(image, size, Image.Resampling.LANCZOS)
                notes.append("Cropped to shape. Check that nothing important was cut.")
        notes.append(f"Resized to {size[0]}×{size[1]} px.")
    while True:
        for quality in range(100, 49, -1) if floor else (100, 95, 90, 82, 74, 66, 58, 50):
            encoded = _jpeg(image, quality)
            if len(encoded) <= limit:
                if len(encoded) < floor:
                    raise ValueError(
                        f"The result is {len(encoded) // 1024} KB, under the minimum. "
                        "Use a sharper, higher-detail scan."
                    )
                notes.append(f"Saved as JPEG, quality {quality}.")
                return encoded, "jpg", notes
        smallest = 400 if spec["kind"] == "photo" else 900
        if "width" in spec or max(image.size) <= smallest:
            raise ValueError("Cannot reach the size limit and stay readable. Retake or rescan.")
        image = image.resize(
            (int(image.width * 0.85), int(image.height * 0.85)), Image.Resampling.LANCZOS
        )
        if "Reduced the resolution." not in notes:
            notes.append("Reduced the resolution.")


def prepare(
    data: bytes, spec: dict, name: str = "", date: str = ""
) -> tuple[bytes, str, list[str]]:
    output, ext, notes = _prepare(data, spec, name, date)
    result = inspect(output)
    if (
        result["type"] != ext
        or (spec.get("max_kb") and len(output) > 1024 * spec["max_kb"])
        or len(output) < 1024 * spec.get("min_kb", 0)
    ):
        raise ValueError("Prepared format or file size failed verification.")
    if spec.get("width") and (result.get("width"), result.get("height")) != (
        spec["width"],
        spec["height"],
    ):
        raise ValueError("Prepared dimensions failed verification.")
    if ext == "pdf" and output != data and inspect(data)["pages"] != result["pages"]:
        raise ValueError("PDF page count changed.")
    return (
        output,
        ext,
        notes + result["warnings"] + ["Reopened output and verified configured limits."],
    )
