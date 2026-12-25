import json

import httpx
import pytest
from pydantic import SecretStr
from sarvamai.core.api_error import ApiError

from backend.app.providers.sarvam import SarvamChat
from backend.app.settings import Settings
from scripts.smoke_sarvam import probe


def synthetic_settings():
    return Settings(
        sarvam_api_key=SecretStr("unit-only"),
        sarvam_smoke_max_requests=1,
        sarvam_chat_model="sarvam-105b",
    )


@pytest.mark.parametrize("code", ["REV-103", "REV-101", "limited"])
def test_single_inference(code):
    requests = []
    events = []

    def respond(request):
        requests.append(request)
        assert (
            request.method == "POST"
            and str(request.url) == "https://api.sarvam.ai/v2/chat/completions"
        )
        assert request.headers["api-subscription-key"] == "unit-only"
        body = json.loads(request.content)
        assert body["max_tokens"] == 128
        assert "வருமானச்" in body["messages"][-1]["content"]
        assert body["tool_choice"]["function"]["name"] == "lookup_service"
        assert body["tools"][0]["function"]["parameters"]["additionalProperties"] is False
        if code == "limited":
            return httpx.Response(429, json={"error": {"message": "rate limit"}})
        call = {
            "id": "tool_test",
            "type": "function",
            "function": {"name": "lookup_service", "arguments": json.dumps({"code": code})},
        }
        return httpx.Response(
            200,
            json={
                "id": "id_test",
                "model": "sarvam-105b",
                "created": 1,
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "tool_calls",
                        "message": {"role": "assistant", "tool_calls": [call]},
                    }
                ],
            },
        )

    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        if code == "REV-103":
            probe(synthetic_settings(), client, events, once=True)
            assert events == [{"id": "id_test", "tokens": None}]
        else:
            with pytest.raises(ApiError if code == "limited" else ValueError):
                probe(synthetic_settings(), client, events, once=True)
    assert len(requests) == 1


def test_transport_failure_spends_attempt():
    attempts = []

    def respond(request):
        attempts.append(1)
        raise httpx.ReadTimeout("timeout")

    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        settings = synthetic_settings()
        with pytest.raises(ValueError):
            probe(settings, client, [])
        chat = SarvamChat(settings, client, max_calls=1)
        with pytest.raises(httpx.ReadTimeout):
            chat.complete([{"role": "user", "content": "hello"}])
        with pytest.raises(ValueError, match="cap"):
            chat.complete([{"role": "user", "content": "hello"}])
    assert attempts == [1]
