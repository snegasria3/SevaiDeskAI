from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT / ".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True
    )
    demo_mode: bool = True

    @field_validator("demo_mode")
    @classmethod
    def demo_only(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Only synthetic demo mode is available in this build")
        return value

    # Local operator mode: accept real customer files on this computer only.
    local_uploads: bool = False
    # Encrypted customer records on this computer. The key file stays outside the data folder.
    vault_enabled: bool = False
    data_dir: Path = ROOT / "data"
    database_url: str = ""
    vault_key: SecretStr = SecretStr("")
    vault_key_file: Path = Path.home() / ".sevaidesk" / "vault.key"
    operator_session_minutes: int = Field(default=480, ge=5, le=720)
    permitted_origin: str = "http://127.0.0.1:5173"
    session_ttl_minutes: int = Field(default=30, ge=1, le=120)
    sarvam_api_key: SecretStr = SecretStr("")
    sarvam_smoke_max_requests: int = Field(default=0, ge=0, le=4)
    sarvam_max_calls_per_turn: int = Field(default=0, ge=0, le=6)
    sarvam_process_call_limit: int = Field(default=0, ge=0, le=50)
    sarvam_usage_file: Path = ROOT / "data" / "sarvam-usage.sqlite"
    sarvam_phase: Literal["development", "verification"] = "development"
    sarvam_credit_limit: int = Field(default=40, ge=0, le=200)
    sarvam_chat_model: str = Field(default="sarvam-105b", pattern=r"^sarvam-[a-z0-9-]+$")
    sarvam_stt_model: str = "saaras:v4"
    sarvam_tts_model: str = "bulbul:v3"
    sarvam_tts_speaker: str = "ritu"
    sarvam_vision_model: str = "gemma4"
    sarvam_translate_model: str = "sarvam-translate:v1"

    @field_validator("permitted_origin")
    @classmethod
    def origin(cls, value: str) -> str:
        url = urlsplit(value)
        if (
            not url.hostname
            or url.username is not None
            or url.path
            or url.query
            or url.fragment
            or url.port == 0
        ):
            raise ValueError("Set PERMITTED_ORIGIN to one origin without a path")
        if url.scheme != "https" and not (
            url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"}
        ):
            raise ValueError("Use HTTPS or local HTTP")
        return value
