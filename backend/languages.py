"""The ten languages of the screen. Most have their own letters, so a wrong one is easy to see."""

import re
from typing import Literal

Lang = Literal["ta", "en", "hi", "te", "kn", "ml", "mr", "bn", "gu", "pa"]
NAMES: dict[str, str] = {
    "ta": "Tamil",
    "en": "English",
    "hi": "Hindi",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "mr": "Marathi",
    "bn": "Bengali",
    "gu": "Gujarati",
    "pa": "Punjabi",
}
_LETTERS = {
    "ta": r"\u0b80-\u0bff",
    "hi": r"\u0900-\u0963\u0966-\u097f",
    "mr": r"\u0900-\u0963\u0966-\u097f",
    "bn": r"\u0980-\u09ff",
    "pa": r"\u0a00-\u0a7f",
    "gu": r"\u0a80-\u0aff",
    "te": r"\u0c00-\u0c7f",
    "kn": r"\u0c80-\u0cff",
    "ml": r"\u0d00-\u0d7f",
}
# Urdu and every Indian script, without the full stop that several of them share.
_ANY = re.compile(r"[\u0600-\u06ff\u0900-\u0963\u0966-\u0dff]")
_OWN = {lang: re.compile(f"[{letters}]") for lang, letters in _LETTERS.items()}


def simple(lang: str) -> str:
    """How a prompt names the language of the reply."""
    return "simple " + NAMES[lang]


def wrong_language(text: str, lang: str) -> bool:
    """Most of the text is in letters of another language."""
    letters = sum(c.isalpha() for c in text)
    if letters <= 12:
        return False
    if lang == "en":
        return len(_ANY.findall(text)) > letters * 0.3
    return len(_OWN[lang].findall(text)) < letters * 0.3


def other_script(text: str, lang: str) -> bool:
    """Speech in one Indian language was written in the letters of another."""
    return lang != "en" and bool(_ANY.search(_OWN[lang].sub("", text)))
