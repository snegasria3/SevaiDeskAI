"""Opt-in synthetic chat and tool probe. Never log request or response content."""

import argparse
import json
import re
from datetime import UTC, datetime
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict
from sarvamai import SarvamAI
from sarvamai.core.api_error import ApiError
from sarvamai.requests.chat_completion_request_message import ChatCompletionRequestMessageParams
from sarvamai.types.create_chat_completion_v2response import CreateChatCompletionV2Response

from backend.app.catalogue import load_catalogue
from backend.app.settings import ROOT, Settings


class Lookup(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    code: Literal["REV-103"]


def probe(settings: Settings, client: httpx.Client, events: list[dict[str, Any]]) -> None:
    key = settings.sarvam_api_key.get_secret_value().strip()
    if not key or settings.sarvam_smoke_max_requests < 4:
        raise ValueError("No credentials or budget")
    model = settings.sarvam_chat_model
    listing = client.get("https://api.sarvam.ai/v2/models")
    listing.raise_for_status()
    if not any(row["id"] == model for row in listing.json()["data"]):
        raise ValueError("Model unavailable")
    sdk = SarvamAI(api_subscription_key=key, httpx_client=client)

    def chat(messages: list[ChatCompletionRequestMessageParams], **options: Any):
        result = sdk.chat.completions_v2(
            model=model,
            messages=messages,
            stream=False,
            reasoning_effort=None,
            max_tokens=128,
            request_options={"max_retries": 0},
            **options,
        )
        if (
            not isinstance(result, CreateChatCompletionV2Response)
            or result.model != model
            or len(result.choices) != 1
        ):
            raise ValueError("Unexpected response")
        events.append(
            {
                "id": result.id if re.fullmatch("[A-Za-z0-9_-]{1,128}", result.id) else None,
                "tokens": result.usage.total_tokens if result.usage else None,
            }
        )
        return result.choices[0]

    greeting = chat([{"role": "user", "content": "Reply only with OK."}])
    if greeting.finish_reason != "stop" or (greeting.message.content or "").strip() != "OK":
        raise ValueError("No valid reply")
    name = "lookup_service"
    messages: list[ChatCompletionRequestMessageParams] = [
        {
            "role": "user",
            "content": "Use lookup_service for REV-103. Reply with only the exact English name it returns.",
        }
    ]
    tool = {
        "type": "function",
        "function": {
            "name": name,
            "description": "Get one public service name.",
            "parameters": Lookup.model_json_schema(),
        },
    }
    answer = chat(
        messages, tools=[tool], tool_choice={"type": "function", "function": {"name": name}}
    )
    calls = answer.message.tool_calls or []
    if answer.finish_reason != "tool_calls" or len(calls) != 1 or calls[0].function.name != name:
        raise ValueError("Unexpected tool")
    call = calls[0]
    args = Lookup.model_validate_json(call.function.arguments)
    service = load_catalogue()["tn-rev-103"]
    if args.code != service.code:
        raise ValueError("Unknown service")
    messages.extend(
        [
            {
                "role": "assistant",
                "content": answer.message.content or "",
                "tool_calls": [
                    {
                        "type": "function",
                        "id": call.id,
                        "function": {"name": name, "arguments": call.function.arguments},
                    }
                ],
            },
            {
                "role": "tool",
                "tool_call_id": call.id,
                "content": json.dumps({"name": service.name.en}),
            },
        ]
    )
    reply = chat(messages, tools=[tool], tool_choice="none")
    if (
        reply.finish_reason != "stop"
        or (reply.message.content or "").strip().casefold() != service.name.en.casefold()
    ):
        raise ValueError("Tool result not confirmed")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chat", action="store_true", required=True)
    parser.add_argument(
        "--live",
        action="store_true",
        help="Authorize one metadata GET and three synthetic chat requests",
    )
    args = parser.parse_args()
    settings = Settings()
    if (
        not args.live
        or not settings.sarvam_api_key.get_secret_value().strip()
        or settings.sarvam_smoke_max_requests != 4
    ):
        print(
            "Blocked. Set SARVAM_API_KEY locally in .env and SARVAM_SMOKE_MAX_REQUESTS=4 only with budget approval. Run with --chat --live."
        )
        return 2
    events: list[dict[str, Any]] = []
    status = "passed"
    try:
        with httpx.Client(timeout=20, follow_redirects=False) as client:
            probe(settings, client, events)
    except (ApiError, httpx.HTTPStatusError) as exc:
        code = exc.status_code if isinstance(exc, ApiError) else exc.response.status_code
        status = f"HTTP {code}"
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        status = "transport or schema failure"
    output = ROOT / "artifacts" / "sarvam-chat.json"
    output.parent.mkdir(exist_ok=True)
    output.write_text(
        json.dumps(
            {
                "model": settings.sarvam_chat_model,
                "timestamp": datetime.now(UTC).isoformat(),
                "status": status,
                "calls": events,
            }
        ),
        encoding="utf-8",
    )
    print("Sarvam chat and tool check", status)
    return 0 if status == "passed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
