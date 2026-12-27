"""Finds reviewed rules that answer a question, with their official source.

This is the retrieval half of RAG. Each checklist item is one passage, so a passage is never cut
in the middle of a rule. Ranking is BM25 with word beginnings, which suits Tamil endings and a
few hundred short passages, costs nothing, and gives the same result every time.
"""

import math
import re
from collections import Counter
from functools import lru_cache
from typing import Any, NamedTuple

from .catalogue import Service, services
from .search import contains, normalize

COMMON = set(
    """a accepted allowed an and are as at be by can card certificate could do does for from get give have how i if in is it its me my
    need needed of on or our please should tell that the their them there this to use used want was
    we what when where which who whose will with would you your document documents paper papers proof valid
    ஆவணம் ஆவணங்கள் என்ன எது எந்த ஒரு இந்த அந்த வேண்டும் தேவை தேவையா முடியுமா ஆகுமா உள்ள மற்றும்
    அல்லது எப்படி ஏற்கப்படுமா அட்டை சான்றிதழ் சான்று சான்றாக""".split()
)
ENOUGH = 2.2  # Below this, a passage shares only an unimportant word with the question.


class Passage(NamedTuple):
    service: Service
    title: str
    text: str
    source: dict[str, str]
    words: Counter[str]


def words(text: str) -> list[str]:
    found = []
    for word in re.split(r"[\s-]+", normalize(text)):
        if len(word) < 2 or word in COMMON:
            continue
        # Tamil adds endings to a word, so its beginning is what matters.
        found.append(word.rstrip("s") if word.isascii() else word[:5])
    return found


def source_of(service: Service, ids: list[str]) -> dict[str, str]:
    s = next((s for s in service.sources if s.id in ids), service.sources[0])
    return {"title": s.issuer.split(" (")[0], "url": s.url, "checked": s.retrieved_date.isoformat()}


@lru_cache
def passages() -> list[Passage]:
    out = []
    for s in services().values():
        questions = {q.id: q.label_en for q in s.questions}
        for r in s.requirements:
            parts = [r.label_en, r.notes_en]
            if r.alternatives:
                parts.append("Any one of: " + "; ".join(a.en for a in r.alternatives))
            if r.condition and "eq" in r.condition:
                parts.append(f"Only if: {questions[r.condition['q']]} {r.condition['eq']}")
            if r.file_spec and r.file_spec.max_bytes:
                parts.append(f"Up to {round(r.file_spec.max_bytes / 1000)} KB")
            tamil = [r.label_ta, r.notes_ta, *(a.ta for a in r.alternatives)]
            text = ". ".join(p.rstrip(".") for p in parts if p)
            index = Counter(words(" ".join([text, r.subject_role.replace("_", " "), *tamil])))
            out.append(Passage(s, r.label_en, text, source_of(s, r.source_ids), index))
        if s.sources:
            for en, ta in zip(s.open_issues, s.open_issues_ta, strict=False):
                index = Counter(words(f"{en} {ta}"))
                out.append(Passage(s, "Not settled", en, source_of(s, []), index))
    return out


@lru_cache
def rarity() -> dict[str, float]:
    count = Counter(w for p in passages() for w in p.words)
    n = len(passages())
    return {w: math.log(1 + (n - c + 0.5) / (c + 0.5)) for w, c in count.items()}


def named_services(question: str) -> set[str]:
    """Every service named. "Widow pension" does not also mean every other pension, but "birth
    certificate for a new PAN" names two."""
    text = normalize(question)
    said: dict[str, set[str]] = {}
    for s in services().values():
        names = {normalize(n) for n in (s.label_en, s.label_ta, *s.aliases)}
        said[s.id] = {n for n in names if n and contains(text, n)}
    every = set().union(*said.values())
    whole = {n for n in every if not any(n != m and n in m for m in every)}
    return {i for i, names in said.items() if names & whole}


def find_passages(question: str, service_id: str | None = None, limit: int = 4) -> list[Passage]:
    """Best passages first. Empty when nothing reviewed answers the question."""
    scope = named_services(question) | ({service_id} if service_id else set())
    # The name of the service says where to look, not what is asked. With a case open, another
    # name is more likely a paper: "Whose PAN card is needed?" for an income certificate.
    about = [service_id] if service_id else scope
    names = {w for i in about if i in services() for w in words(service_names(services()[i]))}
    asked = set(words(question))
    asked = asked - names or asked
    rare = rarity()
    average = sum(p.words.total() for p in passages()) / max(1, len(passages()))
    scored = []
    for p in passages():
        if scope and p.service.id not in scope:
            continue
        score = 0.0
        for w in asked & p.words.keys():
            n = p.words[w]
            score += rare[w] * n * 2.2 / (n + 1.2 * (0.25 + 0.75 * p.words.total() / average))
        if p.service.id == service_id:
            score *= 1.5
        if score >= ENOUGH:
            scored.append((score, p))
    scored.sort(key=lambda x: -x[0])
    return [p for score, p in scored if score >= scored[0][0] * 0.4][:limit]


def whole_checklist(question: str, service_id: str | None) -> list[Passage]:
    """Every rule of the one service meant, for when no single rule stands out."""
    scope = {service_id} if service_id else named_services(question)
    return [p for p in passages() if p.service.id in scope] if len(scope) <= 2 else []


def service_names(s: Service) -> str:
    return " ".join([s.label_en, s.label_ta, *s.aliases])


def as_result(found: list[Passage]) -> list[dict[str, Any]]:
    return [
        {"service": p.service.label_en, "rule": p.text, "source": p.source["title"]} for p in found
    ]
