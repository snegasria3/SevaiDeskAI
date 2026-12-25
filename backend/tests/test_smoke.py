import json

import httpx
import pytest
from pydantic import SecretStr

from backend.app.settings import Settings
from scripts.smoke_sarvam import probe


def test_zero_budget():
    with (
        httpx.Client(
            transport=httpx.MockTransport(lambda r: pytest.fail("network attempt"))
        ) as client,
        pytest.raises(ValueError),
    ):
        probe(Settings(sarvam_api_key=SecretStr("fake"), sarvam_smoke_max_requests=0), client, [])


@pytest.mark.parametrize("case", ["ok", "bad_tool", "invalid_args", "bad_answer", "unauthorized"])
def test_synthetic_sdk(case):
    calls = []
    events = []

    def respond(request):
        assert request.url.host == "api.sarvam.ai"
        calls.append(request.url.path)
        if len(calls) == 1:
            return httpx.Response(200, json={"data": [{"id": "sarvam-105b"}]})
        assert request.headers["api-subscription-key"] == "fake"
        assert request.url.path == "/v2/chat/completions"
        if case == "unauthorized":
            return httpx.Response(403, json={"error": {"message": "private"}})
        data = json.loads(request.content)
        assert data["model"] == "sarvam-105b"
        assert data["reasoning_effort"] is None
        message = {"role": "assistant", "content": "OK"}
        if len(calls) == 3:
            message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "type": "function",
                        "id": "one",
                        "function": {
                            "name": "bad" if case == "bad_tool" else "lookup_service",
                            "arguments": json.dumps(
                                {"code": "unknown" if case == "invalid_args" else "REV-103"}
                            ),
                        },
                    }
                ],
            }
        elif len(calls) == 4:
            result = data["messages"][-1]
            assert result["role"] == "tool" and result["tool_call_id"] == "one"
            assert json.loads(result["content"]) == {"name": "Income certificate"}
            message["content"] = "other" if case == "bad_answer" else "Income certificate"
        return httpx.Response(
            200,
            json={
                "id": "response",
                "model": "sarvam-105b",
                "created": 1,
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "tool_calls" if len(calls) == 3 else "stop",
                        "message": message,
                    }
                ],
            },
        )

    settings = Settings(
        sarvam_api_key=SecretStr("fake"),
        sarvam_chat_model="sarvam-105b",
        sarvam_smoke_max_requests=4,
    )
    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        if case == "ok":
            probe(settings, client, events)
            assert len(events) == 3 and len(calls) == 4
            assert "Income" not in str(events) and "fake" not in str(events)
        elif case == "unauthorized":
            from sarvamai.core.api_error import ApiError

            with pytest.raises(ApiError) as err:
                probe(settings, client, events)
            assert err.value.status_code == 403 and len(calls) == 2
        else:
            with pytest.raises(ValueError):
                probe(settings, client, events)
            assert len(calls) == (4 if case == "bad_answer" else 3)
