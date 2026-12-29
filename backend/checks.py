"""Checks a reply before the operator sees it. Code, not a second model, so it is free and exact."""

import re
import unicodedata

from .passages import words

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


def without_repeats(reply: str, before: list[str]) -> str:
    """The reply without sentences that the operator already read, if anything else is left."""
    seen = {" ".join(words(s)) for text in before for s in re.split(r"(?<=[.!?।])\s", text)}
    parts = re.split(r"(?<=[.!?।])(?=\s)", reply.strip())
    left = "".join(p for p in parts if len(words(p)) < 3 or " ".join(words(p)) not in seen)
    return left.strip() if words(left) else reply


def without_list(reply: str) -> str:
    """The reply without its points. The card below it shows the same papers with their rules."""
    lines = [x for x in reply.splitlines() if not re.match(r"\s*(?:[-*•]|\d+[.)])\s", x)]
    text = "\n".join(lines).strip()
    # "You need:" announced the points that are gone.
    return re.sub(r"(?:^|(?<=[.!?।]))[^.!?।\n]*:$", "", text).strip()


def says_same(sentence: str, question: str) -> bool:
    """The sentence is the question in other clothes, such as "Now tell me whether ..."."""
    asked, said = set(words(question)), set(words(sentence))
    return len(asked) > 1 and len(asked & said) >= len(asked) * 0.6


def without_questions(reply: str, on_screen: str = "") -> str:
    """The reply without the sentences that ask something, or that repeat the question on screen."""
    # The space after a sentence stays with it, so a list keeps its lines.
    parts = re.split(r"(?<=[.!?।])(?=\s)", reply.strip())
    return "".join(
        p for p in parts if not p.rstrip("\"')”’ ").endswith("?") and not says_same(p, on_screen)
    ).strip()
