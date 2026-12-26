"""Paid opt-in probe. Uses only fixed synthetic utterances and a one-page sample."""

import argparse
import asyncio
import base64
import ssl

import httpx
from sarvamai import SarvamAI

from backend.app.catalogue import load_catalogue
from backend.app.centre.agent import model_route
from backend.app.evidence_api import extract_note
from backend.app.providers.sarvam import SarvamChat
from backend.app.settings import Settings
from backend.app.spending import Ledger
from backend.app.studio import sample_record


async def check(group: str):
    settings = Settings(sarvam_phase="development", sarvam_credit_limit=35)
    ledger = Ledger(settings)
    if not settings.sarvam_api_key.get_secret_value():
        raise SystemExit("Missing key")
    with httpx.Client(
        verify=ssl.create_default_context(), timeout=24, follow_redirects=False
    ) as client:
        sdk = SarvamAI(
            api_subscription_key=settings.sarvam_api_key.get_secret_value(), httpx_client=client
        )
        if group == "document":
            count = 0

            async def call(fn):
                nonlocal count
                ledger.reserve("document" if not count else "poll", 5 if not count else 1)
                count += 1
                return fn()

            note = await extract_note(sdk, sample_record("intake"), call)
            print("Document matched synthetic name", (note.name or "").upper() == "SAMPLE KAVIN")
        else:
            cases = {
                "ta": ("ta-IN", "எனக்கு வருமானச் சான்றிதழ் வேண்டும்", "tn-rev-103"),
                "en": ("en-IN", "Start a full field patta transfer", "tn-rev-501"),
                "mixed": ("ta-IN", "Old age pension விண்ணப்பம் தொடங்கவும்", "tn-rev-201"),
            }
            lang, text, expected = cases[group]
            if group in cases:
                ledger.reserve("tts")
                wav = base64.b64decode(
                    sdk.text_to_speech.convert(
                        text=text,
                        language_code=lang,
                        model="bulbul:v3",
                        speaker="ritu",
                        output_audio_codec="wav",
                        request_options={"max_retries": 0},
                    ).audios[0],
                    validate=True,
                )
                if not wav.startswith(b"RIFF"):
                    raise ValueError
                print("Bulbul WAV", len(wav))
                ledger.reserve("stt")
                text = sdk.speech_to_text.transcribe(
                    file=("test.wav", wav, "audio/wav"),
                    model="saaras:v4",
                    language_code=lang,
                    mode="transcribe",
                    request_options={"max_retries": 0},
                ).transcript
                if not text or len(text) > 240:
                    raise ValueError
                print("Saaras transcript received", len(text))
            ledger.reserve("chat")
            chat = SarvamChat(settings, client, max_calls=1)
            tool, args = model_route(chat, text, load_catalogue())
            print(
                "Validated tool",
                tool,
                "expected service",
                args.get("service_id") == expected,
                "tokens",
                chat.events[0]["tokens"],
            )
        print(ledger.status())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", choices=["ta", "en", "mixed", "document"], required=True)
    try:
        asyncio.run(check(parser.parse_args().live))
    except Exception as e:
        print("Probe stopped", type(e).__name__, getattr(e, "status_code", None))
        raise SystemExit(1) from None
