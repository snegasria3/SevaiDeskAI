"""Drafts a letter for a customer. The model never sees who they are: it writes marks such as
{name}, and the operator's browser puts the values in."""

import re

from pydantic import BaseModel, ConfigDict, Field

from .checks import unsupported_figures
from .languages import Lang, simple, wrong_language
from .sarvam import ProviderError, Sarvam

MARKS = ("name", "father_name", "address", "village", "district", "pincode", "mobile", "today")
BLANK = "__________"

PROMPT = """You write short, polite letters that a customer of a service centre in India signs and
hands to an office, a bank, a school or a company.
Write in {language}, in this layout, with an empty line between the parts:
{layout}
Write the fixed words of the layout in that language too.
Use only these marks for the customer's own details, exactly as written: {marks}.
Use a mark only where the layout shows it or a sentence needs it. Everything else that you were
not told, such as a number, a date or an office's address, is
{blank}. Never invent a fact, a name, a number or a law. If no reason was given, do not write one. Do not write a certificate, an
order, or anything in the name of an office. Plain text only, no markdown."""


LAYOUT = {
    "en": """From
{name}
{address}
Phone: {mobile}

To
(who gets it)
__________

Subject: (a few words)

Respected Sir or Madam,

(two or three short paragraphs)

Thank you.

Date: {today}
Place: {village}

Yours faithfully,

{name}""",
    "ta": """அனுப்புநர்
{name}
{address}
கைபேசி: {mobile}

பெறுநர்
(யாருக்கு)
__________

பொருள்: (சில சொற்கள்)

ஐயா / அம்மா,

(இரண்டு அல்லது மூன்று சிறிய பத்திகள்)

நன்றி.

தேதி: {today}
இடம்: {village}

இப்படிக்கு,

{name}""",
}


class LetterBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    about: str = Field(min_length=3, max_length=500)
    lang: Lang = "ta"


def tidy(text: str) -> str:
    """Keeps the marks we know. Any other one becomes a blank to fill in by hand."""
    text = re.sub(r"\{\s*(\w+)\s*\}", lambda m: _mark(m[1]), text)
    return re.sub(r"[*#`]+", "", text).strip()[:2500]


def _mark(word: str) -> str:
    return "{" + word.lower() + "}" if word.lower() in MARKS else BLANK


def write_letter(body: LetterBody, sarvam: Sarvam) -> str:
    marks = ", ".join("{" + m + "}" for m in MARKS)
    messages = [
        {
            "role": "system",
            "content": PROMPT.format(
                language=simple(body.lang),
                layout=LAYOUT["ta" if body.lang == "ta" else "en"],
                marks=marks,
                blank=BLANK,
            ),
        },
        {"role": "user", "content": "The letter is about: " + body.about},
    ]
    answer = sarvam.chat(messages, [], None, max_tokens=2500, model=sarvam.settings.writer_model)
    text = tidy(answer.message.content or "")
    # The marks are in English letters, so they do not count as words of the letter.
    if not text or wrong_language(re.sub(r"\{\w+\}", "", text), body.lang):
        raise ProviderError("unavailable")
    # A figure nobody gave must not reach an office, so it becomes a blank.
    for figure in unsupported_figures(text, body.about):
        text = text.replace(figure, BLANK)
    return text
