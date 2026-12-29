"""Writes the words of the screen in the other eight languages, into frontend/public/lang.

    python -m scripts.translate            only sentences that are new
    python -m scripts.translate hi te      only these languages
    python -m scripts.translate --check    verify coverage without calling Sarvam

English and Tamil stand in the code and are written by people. These lists are made by a model
and nobody who speaks the languages has read them yet, so a correction by hand is welcome: a
sentence that is already in a list is never translated again. Costs a few rupees of the key in .env.
"""

import json
import re
import subprocess
import sys
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from backend.catalogue import services
from backend.config import ROOT, Settings
from backend.languages import NAMES, other_script
from backend.ledger import Ledger
from backend.sarvam import ProviderError, Sarvam

LISTS = ROOT / "frontend" / "public" / "lang"
SIZE = 100
GAP = re.compile(r"\{\w+\}")
# Names that stay as they are. Any other text without a letter of the language was only copied.
KEPT = re.compile(
    r"\b(UPI|PAN|PDF|QR code|QR|ID|SMS|OTP|KB|MB|PM-KISAN|TNPSC Group IV|WhatsApp|Workspace)\b"
)
PAIR = re.compile(r'"(\d+)"\s*:\s*("(?:[^"\\]|\\.)*")')
TASK = """Translate the texts of a computer program into {language} for people at a service \
counter in India who fill government forms for customers.
- Short everyday words, as people in shops speak. Address the reader politely.
- One or two words alone are a button, a menu or a column: translate them as such. "Submitted", \
"Paid", "Earned" and the like say how an application or its money stands.
- "Application" is a request to a government office, "paper" is a document, "portal" is a \
government website, "fee" is money, "AI" stays AI.
- Write in {language} script. Leave OTP, CAPTCHA, PAN, PDF, QR, KB, MB, WhatsApp, Excel, Sarvam, \
SevaiDesk, web addresses and codes as they are.
- "Key" is the secret key of the Sarvam account, "agent" is the AI helper on this screen.
- Copy {{0}}, {{1}}, {{name}} and the like exactly. They stand for names, numbers or other words. Keep “ ”, ₹ and a \
space at the start or end.
Answer with one JSON object: the same numbers, each with its translation. Nothing else."""


def knowledge() -> Iterator[str]:
    """English texts of services with a checklist, their categories and the states."""

    def walk(node: Any) -> Iterator[str]:
        if isinstance(node, list):
            for item in node:
                yield from walk(item)
        if not isinstance(node, dict):
            return
        for key, value in node.items():
            if key == "en" or key.endswith("_en") or key == "open_issues":
                yield from [value] if isinstance(value, str) else value
            else:
                yield from walk(value)

    for service in services().values():
        if service.coverage != "directory_only":
            yield from walk(service.model_dump())
        else:
            yield service.label_en
            yield service.summary_en
    for name in ("categories", "states"):
        path = ROOT / "knowledge" / f"{name}.json"
        yield from walk(json.loads(path.read_text(encoding="utf-8")))


def sentences() -> list[str]:
    command = ["node", str(ROOT / "frontend" / "scripts" / "words.mjs")]
    screen = json.loads(subprocess.run(command, check=True, capture_output=True).stdout)
    return sorted({t for t in (*screen, *knowledge()) if re.search("[A-Za-z]{2}", t)})


def good(en: str, text: str, lang: str) -> bool:
    return (
        bool(text.strip())
        and sorted(GAP.findall(en)) == sorted(GAP.findall(text))
        and not other_script(text, lang)
        and (not text.isascii() or not re.search("[A-Za-z]{2}", KEPT.sub("", text)))
        and len(text) < 40 + 4 * len(en)
    )


def ask(client: Sarvam, task: str, text: str) -> str:
    """One try, and a second one a minute later when Sarvam was busy. A third would only cost."""
    messages = [{"role": "system", "content": task}, {"role": "user", "content": text}]
    # The answer is about half as many tokens as the question has letters.
    size, model = 200 + len(text) * 6 // 10, client.settings.writer_model
    try:
        reply = client.chat(messages, [], max_tokens=size, model=model)
    except ProviderError as error:
        if error.code != "busy":
            raise
        time.sleep(60)
        reply = client.chat(messages, [], max_tokens=size, model=model)
    return reply.message.content or ""


def translate(client: Sarvam, lang: str, texts: list[str]) -> dict[str, str]:
    asked = json.dumps(dict(enumerate(texts, 1)), ensure_ascii=False)
    body = ask(client, TASK.format(language=NAMES[lang]), asked)
    # Read pair by pair, so an answer that was cut off still counts up to there.
    found = {int(n): json.loads(text, strict=False) for n, text in PAIR.findall(body)}
    return {
        # A space at an end belongs to the sentence around it.
        en: en[: len(en) - len(en.lstrip())] + text.strip() + en[len(en.rstrip()) :]
        for n, en in enumerate(texts, 1)
        if good(en, text := found.get(n, ""), lang)
    }


def write(path: Path, words: dict[str, str]) -> None:
    lines = json.dumps(dict(sorted(words.items())), ensure_ascii=False, indent=0)
    path.write_text(lines + "\n", encoding="utf-8", newline="\n")


def main(only: list[str]) -> None:
    wanted = sentences()
    if only == ["--check"]:
        for path in sorted(LISTS.glob("*.json")):
            words = json.loads(path.read_text(encoding="utf-8"))
            missing = sorted(set(wanted) - words.keys())
            if missing:
                print(f"{path.stem}: missing {len(missing)} labels", *missing, sep="\n  ")
                raise SystemExit(1)
        print(f"All {len(wanted)} collected labels are present in each translation list.")
        return
    settings = Settings()
    client = Sarvam(settings, Ledger(settings))
    LISTS.mkdir(exist_ok=True)
    for lang in [x for x in NAMES if x not in ("ta", "en") and (not only or x in only)]:
        path = LISTS / f"{lang}.json"
        old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        words = {en: old[en] for en in wanted if en in old}
        # What went wrong is asked once more in a smaller group.
        for size in (SIZE, 10):
            missing = [en for en in wanted if en not in words]
            for i in range(0, len(missing), size):
                words |= translate(client, lang, missing[i : i + size])
                write(path, words)
        left = [en for en in wanted if en not in words]
        print(f"{NAMES[lang]}: {len(words)} of {len(wanted)}", *left, sep="\n  ")
    print(f"About ₹{sum(t['inr'] for t in client.trace):.2f}")


if __name__ == "__main__":
    main(sys.argv[1:])
