import os
from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT / ".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True
    )

    # For work on this computer only. On the hosted app each operator adds a key in Settings.
    sarvam_api_key: SecretStr = SecretStr("")
    # Operator accounts. Both values are public by design; row level security guards the data.
    supabase_url: str = Field(
        default="", validation_alias=AliasChoices("SUPABASE_URL", "supabase_url")
    )
    supabase_publishable_key: SecretStr = Field(
        default=SecretStr(""),
        validation_alias=AliasChoices(
            "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "supabase_publishable_key"
        ),
    )
    # Estimated rupees the key above may spend before AI switches itself off.
    ai_budget_inr: float = Field(default=10, ge=0, le=200)
    usage_file: Path | None = None
    # Read official pages when asked. Off in tests, which use the saved copy.
    live_sources: bool = True
    chat_model: str = "sarvam-105b"
    # Never thinks before it writes. The planning model sometimes uses up its whole length on
    # thinking, most of all in Tamil, and then returns no words.
    writer_model: str = "sarvam-105b-conversations"
    vision_model: str = "deepseekv4.1-flash-1214"
    # Reads every page too, so it is another family of model. Document AI decides between them.
    second_model: str = "glm5.3-flash"
    judge_model: str = "sarvam-prism"
    stt_model: str = "saaras:v4"
    dictate_model: str = "dictate-v1-2026-11-05"
    tts_model: str = "bulbul:v4-flash"
    tts_speaker_ta: str = "vijay_ta_narration"
    tts_speaker_en: str = "ishita_en_customer"
    # A voice that can show feeling, for messages to customers. Named in the environment only,
    # because not every key may use it. Without it the voice above speaks these too.
    expressive_tts_model: str = ""
    expressive_tts_speaker_ta: str = ""
    expressive_tts_speaker_en: str = ""

    @property
    def hosted(self) -> bool:
        return bool(os.environ.get("VERCEL"))

    @property
    def ledger_path(self) -> Path:
        if self.usage_file:
            return self.usage_file
        return Path("/tmp/usage.jsonl") if self.hosted else ROOT / "data" / "usage.jsonl"
