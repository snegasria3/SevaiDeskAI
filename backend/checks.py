"""Checks a reply before the operator sees it. Code, not a second model, so it is free and exact."""

import re
import unicodedata

# A figure that matters: money, a file size, a time limit, an age, a date or any long number.
FIGURE = re.compile(
    r"(?:₹|rs\.?|ரூ\.?)\s*(\d[\d,.]*)"
    r"|(\d[\d,.]*)\s*-?\s*(?:₹|rupees?|ரூபாய்|kb|mb|கேபி|days?|நாட்|நாள்|weeks?|வார|months?|மாத|"
    r"years?|வயது|ஆண்டு|வருட|रुप|రూపా|ರೂಪಾ|രൂപ|টাকা|રૂપિ|ਰੁਪ|दिन|दिवस|రోజు|ದಿನ|ദിവസ|দিন|દિવસ|ਦਿਨ|%)"
    r"|(\d[\d,./-]{2,})",
    re.I,
)


def plain(number: str) -> str:
    number = number.replace(",", "").strip("./-")
    return re.sub(r"\.0+$", "", number)


def ascii_digits(text: str) -> str:
    """Hindi, Bengali and others also have digits of their own."""
    return "".join(str(unicodedata.digit(c)) if c.isdigit() else c for c in text)


def unsupported_figures(reply: str, seen: str) -> list[str]:
    """Fees, limits and dates in the reply that no tool result or message contained."""
    reply, seen = ascii_digits(reply), ascii_digits(seen)
    known = {plain(n) for n in re.findall(r"\d[\d,./-]*", seen)}
    known |= set(re.findall(r"\d+", seen))
    found = [plain(next(g for g in m.groups() if g)) for m in FIGURE.finditer(reply)]
    # A date may be written another way, so its parts are compared.
    return [f for f in found if f not in known and not set(re.findall(r"\d+", f)) <= known]


PROMISE = re.compile(
    r"\b(?:start(?:ed|ing)?|open(?:ed|ing)?|job|prepar(?:e|ing)|i(?:'ll| will) make)\b"
    r"|தொடங்க|திறக்க|திறந்த|தயாரிக்க",
    re.I,
)


def promises_work(reply: str) -> bool:
    """The reply says that something was opened or started."""
    return bool(PROMISE.search(reply))


def without_questions(reply: str) -> str:
    """The reply without the sentences that ask something."""
    # The space after a sentence stays with it, so a list keeps its lines.
    parts = re.split(r"(?<=[.!?।])(?=\s)", reply.strip())
    return "".join(p for p in parts if not p.rstrip("\"')”’ ").endswith("?")).strip()
