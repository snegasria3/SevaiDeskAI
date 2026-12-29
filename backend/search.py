"""Finds a service or a tool from a typed request without any AI call."""

import re
import unicodedata
from typing import Any

from .catalogue import Service, services


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text).casefold()
    return " ".join(re.sub(r"[^\w\s\u0b80-\u0bff-]", " ", text).split())


def contains(text: str, term: str) -> bool:
    if term.isascii():
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", text))
    # A Tamil word changes its last letter with the sentence, as in கார்ட், கார்டு and கார்டை.
    return term.removesuffix("\u0bcd") in text


PASSPORT_PHOTO = re.compile(
    r"passport[ -]?(?:size|photos?|போட்டோ|புகைப்பட)|பாஸ்போர்ட் ?(?:சைஸ்|அளவு|போட்டோ|புகைப்பட)"
)


def find_services(query: str, limit: int = 5, state: str | None = None) -> list[Service]:
    """Best fit first. With a state, services of other states are left out."""
    text = normalize(query)
    # A passport photo is a job at the counter, not an application for a passport.
    text = PASSPORT_PHOTO.sub(" ", text)
    scored: list[tuple[int, Service]] = []
    for s in services().values():
        if state and s.state not in (None, state):
            continue
        terms = [normalize(t) for t in (*s.aliases, s.label_en, s.label_ta)]
        hits = [len(t) for t in terms if t and contains(text, t)]
        if hits:
            scored.append((max(hits), s))
    scored.sort(key=lambda item: -item[0])
    if not scored:
        return []
    best = scored[0][0]
    # A long specific match ("agricultural income") hides the short one inside it ("income").
    return [s for score, s in scored if score >= best * 0.6][:limit]


SIZE = re.compile(r"(\d{1,4})\s*(kb|கேபி|கே\.பி)", re.I)


# Words that ask for a photo, PDF or print job. The first line that fits wins, so narrow jobs
# come before wide ones. Every group of a line must have a word in the text.
PHOTO = ("photo", "போட்டோ", "புகைப்பட", "passport size", "படம்", "படத்த")
PDF = ("pdf", "பிடிஎஃப்")
PRINT = ("print", "பிரிண்ட்", "அச்சிட", "அச்சு", "a4", "4x6", "sheet")
CARD = ("aadhaar", "aadhar", "voter id", "pan card", "smart card", "ration card", "ஆதார்", "அட்டை")
MAKE = ("make", "create", "design", "new", "உருவாக்", "தயார", "செய்", "போடு", "pannu")
MAKE += ("panna", "seiya", "seyya", "venum", "பண்ண", "வேணும்", "வேண்டும்", "need", "want")
ID_CARD = ("id card", "id-card", "idcard", "identity card", "ஐடி கார்ட்", "ஐடிகார்ட்", "அடையாள அட்டை")
WORKPLACE = ("staff", "student", "school", "college", "shop", "company", "employee", "office")
WORKPLACE += ("பள்ளி", "கல்லூரி", "கடை", "ஊழியர்", "மாணவ")
# Cards that only the government gives. Asking for one is an application, never a design job.
OFFICIAL_CARD = ("voter", "aadhaar", "aadhar", "ration", "pan card", "election", "disability")
OFFICIAL_CARD += ("வாக்காளர்", "ஆதார்", "குடும்ப அட்டை", "மாற்றுத்திறன")
NOT_OURS = (*OFFICIAL_CARD, "proof", "சான்று", "ப்ரூஃப்")
COPIES = re.compile(r"\b[1-9]\d?\b(?! ?(?:kb|mb|mm|cm|x))")
JOBS: list[tuple[str, tuple[tuple[str, ...], ...]]] = [
    ("qr", (("qr code", "qr-code", "க்யூஆர்", "qr குறியீ", "qr"),)),
    ("age", (("age calculator", "calculate age", "வயது கணக்கு", "வயது கணக்கிட"),)),
    ("cover", (("mask", "hide", "மறை", "blur"), (*CARD, "number", "எண்"))),
    ("biodata", (("biodata", "bio data", "bio-data", "resume", "பயோடேட்டா", "ரெஸ்யூம்", "சுயவிவர"),)),
    ("letter", (("letter", "கடிதம்", "கடிதத்த"), (*MAKE, "write", "draft", "எழுது", "எழுதி"))),
    ("rename", (("rename", "கோப்பு பெயர்", "கோப்புகளின் பெயர்"),)),
    ("white", (("background", "பின்னணி", "பேக்கிரவுண்ட்"),)),
    ("idcard", (CARD, ("print", "பிரிண்ட்", "அச்சிட", "a4"))),
    ("newcard", (ID_CARD, (*MAKE, *WORKPLACE))),
    ("newcard", (("ஐடி",), WORKPLACE)),
    ("idcard", (ID_CARD, PRINT)),
    ("print", (("whatsapp", "வாட்ஸ்அப்", "வாட்சப்"), PRINT)),
    ("sheet", (PHOTO, PRINT)),
    ("merge", (PDF, ("merge", "join", "combine", "சேர்க்க", "இணை", "jpg to pdf", "photo to pdf"))),
    ("split", (PDF, ("split", "separate", "பிரி"))),
    ("images", (PDF, ("to jpg", "to image", "jpg ஆக்கு", "படமாக"))),
    ("scan", (("straighten", "நேராக்"),)),
]


def find_tool(query: str) -> dict[str, Any] | None:
    text = normalize(query)
    size = SIZE.search(text)
    target = int(size.group(1)) if size else None

    def has(words: tuple[str, ...]) -> bool:
        return any(contains(text, w) for w in words)

    for tool, groups in JOBS:
        if all(has(g) for g in groups) and not (tool == "newcard" and has(NOT_OURS)):
            return {"tool": tool}
    photo, pdf = has(PHOTO) or "photos" in text, has(PDF)
    # "8 passport size photos": several copies on one page, not one file made smaller.
    several = has(("photos", "copies", "copy", "நகல்", "போட்டோக்கள்")) or COPIES.search(text)
    if photo and several and not target and not pdf:
        return {"tool": "sheet"}
    if has(("signature", "கையொப்ப", "கையெழுத்து")) and not pdf:
        return {"tool": "photo", "target_kb": target}
    if pdf and (
        target
        or has(
            (
                "compress",
                "size",
                "பெரிய",
                "பெரிசா",
                "குறை",
                "சின்ன",
                "சிறிய",
                "big",
                "large",
                "small",
                "smaller",
                "reduce",
            )
        )
    ):
        return {"tool": "compress", "target_kb": target}
    if photo and (target or has(("resize", "crop", "compress", "size"))):
        return {"tool": "photo", "target_kb": target}
    return None
