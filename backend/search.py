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
    return term in text


def find_services(query: str, limit: int = 5) -> list[Service]:
    text = normalize(query)
    text = text.replace("passport size", " ")
    scored: list[tuple[int, Service]] = []
    for s in services().values():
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


def find_tool(query: str) -> dict[str, Any] | None:
    text = normalize(query)
    size = SIZE.search(text)
    target = int(size.group(1)) if size else None

    def has(*words: str) -> bool:
        return any(w in text for w in words)

    photo = has("photo", "போட்டோ", "புகைப்பட", "passport size", "படம்")
    pdf = has("pdf", "பிடிஎஃப்")
    if re.search(r"\bqr\b", text) or has("க்யூஆர்"):
        return {"tool": "qr"}
    if has("age calculator", "calculate age", "வயது கணக்கு", "வயது கணக்கிட"):
        return {"tool": "age"}
    if photo and has("a4", "sheet", "print", "பிரிண்ட்", "அச்சிட", "4x6"):
        return {"tool": "sheet"}
    if has("signature", "கையொப்ப", "கையெழுத்து") and not pdf:
        return {"tool": "photo", "target_kb": target}
    if pdf and has("merge", "join", "combine", "சேர்க்க", "இணை"):
        return {"tool": "merge"}
    if pdf and has("split", "separate", "பிரி"):
        return {"tool": "split"}
    if pdf and (target or has("compress", "size", "பெரிய", "பெரிசா", "குறை", "big", "large")):
        return {"tool": "compress", "target_kb": target}
    if photo and (target or has("resize", "crop", "compress", "size")):
        return {"tool": "photo", "target_kb": target}
    return None
