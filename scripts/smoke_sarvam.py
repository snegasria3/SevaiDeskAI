"""Opt-in synthetic chat and tool probe. Never log request or response content."""

import argparse
import json
from datetime import UTC, datetime
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict
from sarvamai.core.api_error import ApiError
from sarvamai.requests.chat_completion_request_message import ChatCompletionRequestMessageParams
from sarvamai.requests.chat_completion_tool import ChatCompletionToolParams

from backend.app.catalogue import load_catalogue
from backend.app.providers.sarvam import SarvamChat, list_models
from backend.app.settings import ROOT, Settings


class Lookup(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    code: Literal["REV-101", "REV-102", "REV-103", "REV-114"]


def probe(
    settings: Settings, client: httpx.Client, events: list[dict[str, Any]], *, once: bool = False
) -> None:
    required = 1 if once else 4
    if (
        not settings.sarvam_api_key.get_secret_value().strip()
        or settings.sarvam_smoke_max_requests < required
    ):
        raise ValueError("No credentials or budget")
    catalogue = load_catalogue()
    choices = {s.code: s for s in catalogue.values() if s.code.startswith("REV-")}
    service = choices["REV-103"]
    if not once and not any(m.id == settings.sarvam_chat_model for m in list_models(client)):
        raise ValueError("Model unavailable")
    chat = SarvamChat(settings, client, max_calls=1 if once else 3)

    try:
        if not once:
            greeting = chat.complete([{"role": "user", "content": "Reply only with OK."}])
            if greeting.finish_reason != "stop" or (greeting.message.content or "").strip() != "OK":
                raise ValueError("No valid reply")
        name = "lookup_service"
        menu = "\n".join(f"{code} = {s.name.en}" for code, s in sorted(choices.items()))
        messages: list[ChatCompletionRequestMessageParams] = [
            {
                "role": "system",
                "content": f"Select the matching service code from the catalogue and call lookup_service once. After the tool returns, reply only with its exact English name.\n{menu}",
            },
            {"role": "user", "content": "எனக்கு வருமானச் சான்றிதழ் பெற உதவி வேண்டும்."},
        ]
        tool: ChatCompletionToolParams = {
            "type": "function",
            "function": {
                "name": name,
                "description": "Look up a service in the public Tamil Nadu catalogue.",
                "parameters": Lookup.model_json_schema(),
            },
        }
        answer = chat.complete(
            messages, tools=[tool], tool_choice={"type": "function", "function": {"name": name}}
        )
        calls = answer.message.tool_calls or []
        if (
            answer.finish_reason != "tool_calls"
            or len(calls) != 1
            or calls[0].function.name != name
            or not calls[0].id
        ):
            raise ValueError("Unexpected tool")
        call = calls[0]
        args = Lookup.model_validate_json(call.function.arguments)
        matched = choices[args.code]
        if matched.id != service.id or not matched.sources:
            raise ValueError("Unexpected service")
        if once:
            return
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
                    "content": json.dumps({"name": matched.name.en}),
                },
            ]
        )
        reply = chat.complete(messages, tools=[tool], tool_choice="none")
        if (
            reply.finish_reason != "stop"
            or (reply.message.content or "").strip().casefold() != service.name.en.casefold()
        ):
            raise ValueError("Tool result not confirmed")
    finally:
        events.extend(chat.events)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument(
        "--chat",
        action="store_true",
        help="One catalogue GET and three chat completions including a tool round trip",
    )
    modes.add_argument(
        "--once",
        action="store_true",
        help="One Tamil tool selection and local lookup, no follow-up request",
    )
    parser.add_argument("--live", action="store_true", help="Allow the selected network check")
    args = parser.parse_args()
    settings = Settings()
    limit = 1 if args.once else 4
    if (
        not args.live
        or not settings.sarvam_api_key.get_secret_value().strip()
        or settings.sarvam_smoke_max_requests < limit
    ):
        print(
            f"Blocked. Set SARVAM_API_KEY locally and SARVAM_SMOKE_MAX_REQUESTS={limit} with budget approval. Use --live."
        )
        return 2
    events: list[dict[str, Any]] = []
    status = "passed"
    try:
        with httpx.Client(timeout=20, follow_redirects=False) as client:
            probe(settings, client, events, once=args.once)
    except (ApiError, httpx.HTTPStatusError) as exc:
        code = exc.status_code if isinstance(exc, ApiError) else exc.response.status_code
        status = f"HTTP {code}"
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        status = "transport or schema failure"
    output = ROOT / "artifacts" / ("sarvam-once.json" if args.once else "sarvam-chat.json")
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
