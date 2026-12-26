"""Every paid Sarvam call goes through this class, using the official SDK."""

import base64
import json
import re
import wave
from io import BytesIO
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sarvamai import SarvamAI
from sarvamai.core.api_error import ApiError

from .config import Settings
from .ledger import Ledger, chat_cost, document_cost, speech_cost, voice_cost

ONCE: Any = {"max_retries": 0}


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

    def _call(self, fn, **kwargs):
        try:
            return fn(request_options=ONCE, **kwargs)
        except (ApiError, httpx.HTTPError, ValidationError) as error:
            raise explain(error) from error

    def chat(
        self, messages: list[Any], tools: list[Any], choice: Any = "auto", max_tokens: int = 2000
    ) -> Any:
        # Tamil text can use about one token per character, so estimate high.
        size = len(json.dumps([messages, tools], ensure_ascii=False)) // 2
        self.ledger.reserve("chat", chat_cost(size, max_tokens))
        result = self._call(
            self.sdk.chat.completions_v2,
            model=self.settings.chat_model,
            messages=messages,
            tools=tools,
            tool_choice=choice,
            stream=False,
            reasoning_effort="low",
            temperature=0.2,
            max_tokens=max_tokens,
        )
        if not getattr(result, "choices", None):
            raise ProviderError("unavailable")
        return result.choices[0]

    def transcribe(self, clip: bytes, language: Literal["ta-IN", "en-IN", "unknown"]) -> str:
        self.ledger.reserve("speech_to_text", speech_cost(wav_seconds(clip)))
        result = self._call(
            self.sdk.speech_to_text.transcribe,
            file=("request.wav", clip, "audio/wav"),
            model=self.settings.stt_model,
            language_code=language,
            mode="transcribe" if language == "en-IN" else "codemix",
        )
        return result.transcript.strip()[:500]

    def speak(self, text: str, language: Literal["ta-IN", "en-IN"]) -> bytes:
        self.ledger.reserve("text_to_speech", voice_cost(len(text)))
        tamil = language == "ta-IN"
        result = self._call(
            self.sdk.text_to_speech.convert,
            text=text,
            language_code=language,
            model=self.settings.tts_model,
            speaker=self.settings.tts_speaker_ta if tamil else self.settings.tts_speaker_en,
            output_audio_codec="mp3",
        )
        return base64.b64decode(result.audios[0])

    def start_extract(self, data: bytes, mime: str, pages: int, language: str) -> str:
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
