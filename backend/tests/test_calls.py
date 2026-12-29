import base64
import json
from datetime import datetime

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.calls import INDIA, CallBody, CallProblem, Calls
from backend.config import Settings
from backend.main import create_app
from backend.official import Official

from .test_api import BASE, HEADERS, FakeSarvam, make  # noqa: F401

CALL = {
    "org": "org-1",
    "workspace": "ws-1",
    "agent": "agent-1",
    "version": 2,
    "connection": "conn-1",
    "caller": "+914400000000",
    "to": "9000000001",
    "words": "வணக்கம். உங்கள் வருமானச் சான்றிதழ் தயார்.",
    "lang": "ta",
}
KEY = {"X-Calling-Key": "calling-key-123456"}


def at(hour):
    return lambda: datetime(2026, 12, 29, hour, 0, tzinfo=INDIA)


@pytest.fixture
def ring(tmp_path):
    def build(answer, hour=11):
        seen = []

        def fake(request):
            seen.append(request)
            return answer

        config = Settings(_env_file=None, usage_file=tmp_path / "u.jsonl")  # type: ignore[call-arg]
        calls = Calls(httpx.MockTransport(fake), at(hour))
        app = create_app(config, None, Official(False), calls=calls)
        return TestClient(app, base_url=BASE, headers=HEADERS), seen

    return build


def test_a_call_goes_through_the_operators_own_agent(ring):
    client, seen = ring(httpx.Response(200, json={"attempt_id": "a-1"}))
    assert client.post("/api/call", json=CALL, headers=KEY).json() == {"id": "a-1"}
    [request] = seen
    assert request.url.path.endswith("/orgs/org-1/workspaces/ws-1/outbounds")
    assert request.headers["x-api-key"] == KEY["X-Calling-Key"]
    sent = json.loads(request.content)
    assert sent["user_config"] == {"user_phone_number": "+919000000001"}
    said = sent["app_config"]["app_overrides"]
    assert said == {
        "initial_bot_message": CALL["words"],
        "initial_language_name": "Tamil",
    }


@pytest.mark.parametrize("hour", [8, 21, 23])
def test_nobody_is_rung_at_night(ring, hour):
    client, seen = ring(httpx.Response(200, json={"attempt_id": "a"}), hour)
    r = client.post("/api/call", json=CALL, headers=KEY)
    assert (r.status_code, r.json()["detail"]["code"], seen) == (502, "call_hours", [])


@pytest.mark.parametrize(
    "answer, code",
    [(401, "call_key"), (402, "provider_credits"), (422, "call_setup"), (500, "call_failed")],
)
def test_problems_have_their_own_words(ring, answer, code):
    client, _ = ring(httpx.Response(answer, json={}))
    assert client.post("/api/call", json=CALL, headers=KEY).json()["detail"]["code"] == code


@pytest.mark.parametrize(
    "wrong", [{"to": "12345"}, {"org": "../x"}, {"words": "OTP 1234 5678 9012 is your number"}]
)
def test_what_may_not_go_out_is_refused(ring, wrong):
    client, seen = ring(httpx.Response(200, json={"attempt_id": "a"}))
    r = client.post("/api/call", json={**CALL, **wrong}, headers=KEY)
    assert r.status_code == 422 and not seen
    assert "12345" not in r.text


def test_a_call_needs_the_calling_key(ring):
    client, seen = ring(httpx.Response(200, json={"attempt_id": "a"}))
    assert client.post("/api/call", json=CALL).status_code == 422
    assert not seen


def test_no_network_is_a_problem_not_a_crash():
    def broken(request):
        raise httpx.ConnectError("no")

    with pytest.raises(CallProblem):
        Calls(httpx.MockTransport(broken), at(11)).ring(CallBody(**CALL), "k")


SOUND = httpx.Response(200, json={"request_id": "r", "audios": [base64.b64encode(b"mp3").decode()]})


def test_a_message_to_a_customer_uses_the_expressive_voice(make):  # noqa: F811
    client, fake = make(SOUND, expressive_tts_model="new-voice")
    r = client.post("/api/say", json={"text": "உங்கள் சான்றிதழ் தயார்.", "feeling": "happy"})
    body = json.loads(fake.sent[-1].content)
    assert (r.content, body["model"]) == (b"mp3", "new-voice")
    assert body["text"].startswith("<happy>")
    # Its name stays out of what the screen can show.
    assert "new-voice" not in r.headers["X-Used"]


def test_the_usual_voice_answers_when_the_new_one_may_not_be_used(make):  # noqa: F811
    client, fake = make(httpx.Response(403, json={}), SOUND, expressive_tts_model="new-voice")
    r = client.post("/api/say", json={"text": "உங்கள் சான்றிதழ் தயார்.", "feeling": "happy"})
    body = json.loads(fake.sent[-1].content)
    assert (r.content, body["model"]) == (b"mp3", "bulbul:v4-flash")
    assert "<" not in body["text"]
