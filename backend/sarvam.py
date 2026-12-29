"""Every paid Sarvam call goes through this class, using the official SDK."""

import base64
import copy
import json
import re
import time
import wave
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from typing import Any

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sarvamai import SarvamAI
from sarvamai.core.api_error import ApiError

from .config import Settings
from .languages import other_script
from .ledger import (
    Ledger,
    OwnKeyLedger,
    chat_cost,
    dictate_cost,
    document_cost,
    speech_cost,
    translate_cost,
    voice_cost,
)
from .vision import (
    FIND,
    PORTRAIT,
    READ,
    Look,
    Portrait,
    has_answer,
    read_look,
    read_portrait,
    two_readers,
)

ONCE: Any = {"max_retries": 0}
# Reading a page needs no thinking. With it, a full page such as an Aadhaar letter used up the
# whole length in 2 of 4 tries, and nothing came back (measured, see docs/testing.md).
READING_EFFORT = {"gemma4": None, "glm5.3-flash": "low"}
# With no thinking at all, the planning model answered rules from memory, so it thinks a little.
CHAT_EFFORT = {"gemma4": None, "deepseekv4.1-flash-1214": "none"}


class ProviderError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def explain(error: Exception) -> ProviderError:
    status = getattr(error, "status_code", None)
    codes = {401: "key", 403: "key", 402: "credits", 429: "busy"}
    if isinstance(error, httpx.TimeoutException):
        return ProviderError("timeout")
    return ProviderError(codes.get(status or 0, "unavailable"))


class Fields(BaseModel):
    """What we ask Document AI to read. It is evidence for review, not proof."""

    model_config = ConfigDict(extra="ignore")
    document_type: str | None = Field(None, max_length=120)
    name: str | None = Field(None, max_length=120)
    date_of_birth: str | None = Field(None, max_length=40)
    father_name: str | None = Field(None, max_length=120)
    address: str | None = Field(None, max_length=400)
    monthly_income: str | None = Field(None, max_length=40)


EXTRACT_SCHEMA = json.dumps(
    {
        "type": "object",
        "properties": {
            "document_type": {"type": "string", "description": "Kind of document, as titled"},
            "name": {
                "type": "string",
                "description": "Name of the person this document belongs to, exactly as printed",
            },
            "date_of_birth": {"type": "string", "description": "Birth date exactly as printed"},
            "father_name": {"type": "string", "description": "Father name exactly as printed"},
            "address": {"type": "string", "description": "Address exactly as printed"},
            "monthly_income": {"type": "string", "description": "Monthly income, if printed"},
        },
    }
)


def wav_seconds(data: bytes) -> float:
    with wave.open(BytesIO(data), "rb") as audio:
        if (audio.getnchannels(), audio.getframerate(), audio.getsampwidth()) != (1, 16000, 2):
            raise ValueError("format")
        frames = audio.getnframes()
        if len(audio.readframes(frames)) != frames * 2:
            raise ValueError("truncated")
    seconds = frames / 16000
    if not 0.3 <= seconds <= 25:
        raise ValueError("duration")
    return seconds


class Sarvam:
    def __init__(self, settings: Settings, ledger: Ledger, transport: Any = None):
        self.settings = settings
        self.ledger = ledger
        self.http = httpx.Client(timeout=40, follow_redirects=False, transport=transport)
        self.sdk = SarvamAI(
            api_subscription_key=settings.sarvam_api_key.get_secret_value(), httpx_client=self.http
        )
        # What this request used: operation, model, time and estimated rupees. Never any content.
        self.trace: list[dict[str, Any]] = []

    def session(self, own_key: str = "") -> "Sarvam":
        """A view for one request, with its own trace and, if given, the operator's own key."""
        view = copy.copy(self)
        view.trace = []
        if own_key:
            view.ledger = OwnKeyLedger(self.settings)
            view.sdk = SarvamAI(api_subscription_key=own_key, httpx_client=self.http)
        return view

    def _note(self, op: str, model: str, started: float, inr: float) -> None:
        ms = round((time.monotonic() - started) * 1000)
        self.trace.append({"op": op, "model": model, "ms": ms, "inr": round(inr, 4)})

    def _chat_paid(self, result: Any, model: str, estimate: float) -> float:
        usage = getattr(result, "usage", None)
        if not usage:
            return estimate
        return chat_cost(usage.prompt_tokens or 0, usage.completion_tokens or 0, model)

    def _call(self, fn, **kwargs):
        try:
            return fn(request_options=ONCE, **kwargs)
        except (ApiError, httpx.HTTPError, ValidationError) as error:
            raise explain(error) from error

    def chat(
        self,
        messages: list[Any],
        tools: list[Any],
        choice: Any = "auto",
        max_tokens: int = 2000,
        model: str | None = None,
        effort: str = "low",
    ) -> Any:
        model = model or self.settings.chat_model
        started = time.monotonic()
        # Tamil text can use about one token per character, so estimate high.
        size = len(json.dumps([messages, tools], ensure_ascii=False)) // 2
        estimate = chat_cost(size, max_tokens, model)
        self.ledger.reserve("chat", estimate)
        result = self._call(
            self.sdk.chat.completions_v2,
            model=model,
            messages=messages,
            # A question without tools leaves both out.
            **({"tools": tools, "tool_choice": choice} if tools else {}),
            stream=False,
            reasoning_effort=CHAT_EFFORT.get(model, effort),
            temperature=0.2,
            max_tokens=max_tokens,
        )
        if not getattr(result, "choices", None):
            raise ProviderError("unavailable")
        self._note("chat", model, started, self._chat_paid(result, model, estimate))
        return result.choices[0]

    def _see(self, prompt: str, data: str, model: str | None = None) -> str:
        model = model or self.settings.vision_model
        started = time.monotonic()
        estimate = chat_cost(2000, 2000, model)
        self.ledger.reserve("vision", estimate)
        content = [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": data}},
        ]
        result = self._call(
            self.sdk.chat.completions_v2,
            model=model,
            messages=[{"role": "user", "content": content}],
            stream=False,
            reasoning_effort=READING_EFFORT.get(model, "none"),
            temperature=0,
            max_tokens=2000,
            response_format={"type": "json_object"},
        )
        if not getattr(result, "choices", None):
            raise ProviderError("unavailable")
        self._note("vision", model, started, self._chat_paid(result, model, estimate))
        return result.choices[0].message.content or ""

    def look(self, picture: bytes) -> Look:
        """Finds the page in a photo, says what it is and which way up it is."""
        data = "data:image/jpeg;base64," + base64.b64encode(picture).decode()
        with ThreadPoolExecutor(2) as both:
            found = both.submit(self._see, FIND, data)
            read = both.submit(self._see, READ, data)
            text = read.result()
            if not has_answer(text):
                text = self._see(READ, data, self.settings.second_model)
            if not has_answer(text):
                # A page that nobody could read must not pass as a paper of no known kind.
                raise ProviderError("unread")
            return read_look(found.result(), text)

    def read_page(self, page: bytes) -> Look:
        """Reads the straightened page with two models of different families, because each of them
        sometimes misreads a digit or a letter. Numbers they do not agree on are left out."""
        data = "data:image/jpeg;base64," + base64.b64encode(page).decode()

        def read(model: str) -> Look | ProviderError:
            try:
                text = self._see(READ, data, model)
            except ProviderError as error:
                return error
            return read_look("", text) if has_answer(text) else ProviderError("unread")

        with ThreadPoolExecutor(2) as both:
            tries = list(both.map(read, (self.settings.vision_model, self.settings.second_model)))
        looks = [t for t in tries if isinstance(t, Look)]
        if not looks:
            raise next(t for t in tries if isinstance(t, ProviderError))
        return two_readers(*looks) if len(looks) == 2 else looks[0]

    def portrait(self, picture: bytes) -> Portrait:
        """Where the photo and the head are, so a passport photo is cut the right way."""
        data = "data:image/jpeg;base64," + base64.b64encode(picture).decode()
        return read_portrait(self._see(PORTRAIT, data))

    def _decide(self, questions: dict[str, Any], state: dict[str, Any], tokens: int) -> list[float]:
        """The probability of "yes" for each question, from the decisions model."""
        model = self.settings.judge_model
        started = time.monotonic()
        estimate = chat_cost(tokens, 0, model)
        self.ledger.reserve("decide", estimate)
        result = self._call(
            self.sdk.decisions.create, model=model, state=state, questions=questions
        )
        self._note("decide", model, started, estimate)
        return [round(float(getattr(result.answers[q], "noul", 0.5)), 3) for q in questions]

    def fits(self, pairs: list[tuple[str, str]]) -> list[float]:
        """How likely each box of a form really asks for the detail another model chose."""
        questions: dict[str, Any] = {
            f"p{i}": {
                "type": "noul",
                "instructions": f"In pair p{i}, does the box on the form ask for this detail of the "
                "applicant?",
                "criteria": {
                    "true": "The box means the same detail, in any language or wording",
                    "false": "The box asks for something else, or is about another person, a shop, "
                    "a school or a bank",
                },
            }
            for i in range(len(pairs))
        }
        state = {f"p{i}": {"box": a, "detail": b} for i, (a, b) in enumerate(pairs)}
        return self._decide(questions, state, 300 + 150 * len(pairs))

    def same_person(self, pairs: list[tuple[str, str]]) -> list[float]:
        """How likely each pair of written names is one person. Advice for the operator only."""
        questions: dict[str, Any] = {
            f"p{i}": {
                "type": "noul",
                "instructions": f"In pair p{i}, are the two names the same person's name?",
                "criteria": {
                    "true": "Same name with initials, word order, small spelling or a Tamil and "
                    "English spelling of the same sounds",
                    "false": "Names that sound different",
                },
            }
            for i in range(len(pairs))
        }
        state = {f"p{i}": {"first": a, "second": b} for i, (a, b) in enumerate(pairs)}
        return self._decide(questions, state, 300 + 150 * len(pairs))

    def translate(self, text: str, language: str) -> str:
        started = time.monotonic()
        inr = translate_cost(len(text))
        self.ledger.reserve("translate", inr)
        result = self._call(
            self.sdk.text.translate,
            input=text,
            source_language_code="en-IN",
            target_language_code=language,
            model="sarvam-translate:v1",
        )
        self._note("translate", "sarvam-translate:v1", started, inr)
        return result.translated_text

    def in_tamil(self, name: str) -> str:
        """The same name in Tamil letters. A suggestion, because English spelling is not exact."""
        started = time.monotonic()
        inr = translate_cost(len(name))
        self.ledger.reserve("transliterate", inr)
        result = self._call(
            self.sdk.text.transliterate,
            input=name,
            source_language_code="en-IN",
            target_language_code="ta-IN",
        )
        self._note("transliterate", "transliterate", started, inr)
        return result.transliterated_text.strip()

    def check_key(self) -> None:
        """Asks for the free model list, which only a working key can read."""
        try:
            key = self.sdk._client_wrapper.api_subscription_key
            r = self.http.get(
                "https://api.sarvam.ai/v2/models", headers={"api-subscription-key": key}
            )
            r.raise_for_status()
        except httpx.HTTPStatusError as error:
            raise explain(error.response) from error  # type: ignore[arg-type]
        except httpx.HTTPError as error:
            raise explain(error) from error

    def transcribe(self, clip: bytes, own: str, sure: bool = False) -> str:
        """`own` is the language of the counter. Automatic detection sometimes takes it for a
        neighbouring one, such as Telugu for Tamil. Then it listens again and is told."""
        language = f"{own}-IN" if sure else "unknown"
        started = time.monotonic()
        inr = speech_cost(wav_seconds(clip))
        self.ledger.reserve("speech_to_text", inr)
        result = self._call(
            self.sdk.speech_to_text.transcribe,
            file=("request.wav", clip, "audio/wav"),
            model=self.settings.stt_model,
            language_code=language,
            mode="codemix",
        )
        self._note("speech_to_text", self.settings.stt_model, started, inr)
        text = result.transcript.strip()[:500]
        if not sure and other_script(text, own):
            return self.transcribe(clip, own, True)
        return text

    def dictate(self, clip: bytes, terms: list[str], own: str, sure: bool = False) -> str:
        """A spoken request as clean written text, without "um" and with our own words spelled right."""
        started = time.monotonic()
        inr = dictate_cost(wav_seconds(clip))
        self.ledger.reserve("dictate", inr)
        result = self._call(
            self.sdk.dictate.transcribe,
            file=("request.wav", clip, "audio/wav"),
            model=self.settings.dictate_model,
            language_code=f"{own}-IN" if sure else "auto",
            mode="codemix",
            style={"preset": "clean"},
            vocabulary=[{"word": t} for t in terms],
        )
        self._note("dictate", self.settings.dictate_model, started, inr)
        text = result.text.strip()[:500]
        if not sure and other_script(text, own):
            return self.dictate(clip, terms, own, True)
        return text

    def speak(self, text: str, language: str, feeling: str = "") -> bytes:
        s = self.settings
        tamil = language == "ta-IN"
        usual = s.tts_speaker_ta if tamil else s.tts_speaker_en
        if feeling and s.expressive_tts_model:
            own = s.expressive_tts_speaker_ta if tamil else s.expressive_tts_speaker_en
            marked = f"<happy> {text}" if feeling == "happy" else text
            try:
                return self._voice(marked, language, s.expressive_tts_model, own or usual)
            except ProviderError:
                pass  # This key may not use that voice yet. The usual one says the same words.
        return self._voice(text, language, s.tts_model, usual)

    def _voice(self, text: str, language: str, model: str, speaker: str) -> bytes:
        started = time.monotonic()
        inr = voice_cost(len(text))
        self.ledger.reserve("text_to_speech", inr)
        result = self._call(
            self.sdk.text_to_speech.convert,
            text=text,
            language_code=language,
            model=model,
            speaker=speaker,
            output_audio_codec="mp3",
        )
        shown = model if model == self.settings.tts_model else "expressive voice"
        self._note("text_to_speech", shown, started, inr)
        return base64.b64decode(result.audios[0])

    def start_extract(self, data: bytes, mime: str, pages: int, language: str) -> str:
        started = time.monotonic()
        self.ledger.reserve("document_ai", document_cost(pages))
        suffix = {"application/pdf": "pdf", "image/png": "png"}.get(mime, "jpg")
        job = self._call(
            self.sdk.doc_ai.extract,
            file=[(f"document.{suffix}", data, mime)],
            schema=EXTRACT_SCHEMA,
            language=language,
            output_format="json",
            mode="basic",
        )
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,160}", job.job_id):
            raise ProviderError("unavailable")
        self._note("document_ai", "sarvam-vision", started, document_cost(pages))
        return job.job_id

    def extract_result(self, job_id: str) -> tuple[str, dict[str, Any] | None]:
        state = self._call(self.sdk.doc_ai.get_status, job_id=job_id).status
        if state in {"pending", "running"}:
            return "running", None
        if state not in {"completed", "partially_completed"}:
            return "failed", None
        out = self._call(self.sdk.doc_ai.get_results, job_id=job_id)
        raw = out.result if out.type == "extract" else {}
        text = {k: str(v)[:400] for k, v in raw.items() if v not in (None, "", [], {})}
        return "completed", Fields.model_validate(text).model_dump(exclude_none=True)
