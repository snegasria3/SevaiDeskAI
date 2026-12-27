"""Measures the rule search on fixed questions, free of charge: python -m scripts.evaluate

Each line of knowledge/questions.json names the rule that must reach the model, or null when the
right result is that no rule matches.
"""

import json
import sys

from backend.catalogue import KNOWLEDGE
from backend.passages import find_passages, whole_checklist


def results() -> list[tuple[bool, str, str]]:
    out = []
    for q in json.loads((KNOWLEDGE / "questions.json").read_text(encoding="utf-8")):

        def titles(passages):
            return [f"{p.service.id}/{p.title}" for p in passages]

        want = q["find"]
        found = titles(find_passages(q["ask"], q.get("open")))
        if want is None:
            good = not found
        else:
            good = want in (found or titles(whole_checklist(q["ask"], q.get("open"))))
        out.append((good, q["ask"], ", ".join(found) or "whole checklist, or nothing"))
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    rows = results()
    for good, ask, found in rows:
        print("ok  " if good else "MISS", ask, "->", found)
    print(f"{sum(r[0] for r in rows)} of {len(rows)} correct")
