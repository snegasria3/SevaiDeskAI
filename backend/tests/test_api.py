import io
import json
import wave

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.config import Settings
from backend.ledger import Ledger
from backend.main import create_app
from backend.official import Official
from backend.sarvam import Sarvam

BASE = "http://localhost"
HEADERS = {"Origin": BASE, "X-SevaiDesk": "1"}


class FakeSarvam:
    """Answers HTTP calls from a queue, so no test can reach the network."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.sent = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.sent.append(request)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, httpx.Response) else httpx.Response(200, json=reply)


def chat(content="", *calls):
    tools = [
        {"id": f"c{i}", "type": "function", "function": {"name": n, "arguments": json.dumps(a)}}
        for i, (n, a) in enumerate(calls)
    ]
    message = {"role": "assistant", "content": content, "tool_calls": tools or None}
    choice = {"index": 0, "finish_reason": "tool_calls" if tools else "stop", "message": message}
    usage = {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}
    return {
        "id": "x",
        "object": "chat.completion",
        "created": 1,
        "model": "sarvam-105b",
        "choices": [choice],
        "usage": usage,
    }


@pytest.fixture
def make(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)

    def build(*replies, address="127.0.0.1", key="test", **settings):
        config = Settings(
            _env_file=None,  # type: ignore[call-arg]
            sarvam_api_key=key,
            usage_file=tmp_path / "usage.jsonl",
            **settings,
        )
        fake = FakeSarvam(*replies)
        sarvam = Sarvam(config, Ledger(config), httpx.MockTransport(fake)) if key else None
        app = create_app(config, sarvam, Official(False))
        return TestClient(app, base_url=BASE, headers=HEADERS, client=(address, 5000)), fake

    return build


def wav(seconds=1.0):
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\0\0" * int(16000 * seconds))
    return out.getvalue()


def code(response):
    return response.json()["detail"]["code"]


def test_public_reads_and_headers(make):
    client, _ = make(key="")
    r = client.get("/api/health")
    assert r.json() == {"ok": True, "ai": "off", "services": 50}
    assert r.headers["cache-control"] == "no-store"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert len(client.get("/api/services").json()["services"]) == 50
    assert client.get("/api/services/income").json()["official_code"] == "REV-103"
    assert client.get("/api/services/nope").status_code == 404
    assert client.get("/api/nope").status_code == 404


def test_other_sites_cannot_post(make):
    client, _ = make()
    body = {"text": "income"}
    assert client.post("/api/search", json=body).status_code == 200
    for bad in ({"Origin": "https://evil.example"}, {"Origin": ""}, {"X-SevaiDesk": ""}):
        assert code(client.post("/api/search", json=body, headers=bad)) == "origin"


def test_large_and_malformed_bodies(make):
    client, fake = make()
    assert client.post("/api/extract?consent=true", content=b"x" * 4_400_001).status_code == 413
    assert client.post("/api/search", json={"text": "a", "extra": 1}).status_code == 422
    assert client.post("/api/evaluate", json={"service_id": "nope"}).status_code == 404
    assert not fake.sent


def test_ai_is_closed_to_strangers(make, monkeypatch):
    ask = {"text": "income"}
    client, fake = make(address="203.0.113.5")
    assert code(client.post("/api/agent", json=ask)) == "ai_off"
    client, fake = make(address="203.0.113.5", demo_access_code="open-sesame")
    assert client.get("/api/health").json()["ai"] == "locked"
    wrong = client.post("/api/agent", json=ask, headers={"X-Access-Code": "nope"})
    assert code(wrong) == "ai_locked"
    good = client.get("/api/health", headers={"X-Access-Code": "open-sesame"})
    assert good.json()["ai"] == "live"
    # On Vercel the caller can look local, so the code is still needed.
    monkeypatch.setenv("VERCEL", "1")
    assert client.get("/api/health").json()["ai"] == "locked"
    assert not fake.sent


def test_agent_opens_service_and_records_stated_answer(make):
    client, fake = make(
        chat("", ("find_service", {"query": "income certificate"})),
        chat("", ("open_service", {"service_id": "income"})),
        chat(
            "",
            (
                "set_answer",
                {"question_id": "salaried", "value": True, "quote": "father gets salary"},
            ),
            # Invented words, then the same words used twice.
            ("set_answer", {"question_id": "land", "value": False, "quote": "no land"}),
            (
                "set_answer",
                {"question_id": "business", "value": False, "quote": "father gets salary"},
            ),
        ),
        chat("வருமானச் சான்றிதழ் திறக்கப்பட்டது."),
    )
    r = client.post("/api/agent", json={"text": "income, father gets salary"}).json()
    assert [a["type"] for a in r["actions"]] == ["open_service", "set_answer"]
    assert r["reply"].startswith("வருமான")
    assert len(fake.sent) == 4


def test_agent_refuses_bad_tool_calls(make):
    client, _ = make(
        chat(
            "",
            ("submit_application", {}),
            ("open_service", {"service_id": "made-up"}),
            ("open_service", {"service_id": "income", "admin": True}),
            ("prepare_file", {"file_id": "f9", "requirement_id": "photo"}),
            ("set_answer", {"question_id": "land", "value": True, "quote": "go"}),
        ),
        chat("ok"),
    )
    body = {"text": "go", "service_id": "income", "answers": {"land": False}}
    r = client.post("/api/agent", json=body).json()
    assert r["actions"] == []
    assert not any(x["ok"] for x in r["log"])


def test_agent_always_ends_with_an_answer(make):
    client, fake = make(*[chat("", ("check_readiness", {}))] * 4, chat("Three papers are missing."))
    r = client.post("/api/agent", json={"text": "loop", "service_id": "income", "lang": "en"})
    assert r.json()["reply"] == "Three papers are missing."
    assert [json.loads(x.content)["tool_choice"] for x in fake.sent] == ["auto"] * 4 + ["none"]


def test_empty_model_answer_falls_back_to_the_rules(make):
    client, _ = make(chat("\n"))
    body = {"text": "what is left", "service_id": "income", "lang": "en"}
    assert "Documents still needed" in client.post("/api/agent", json=body).json()["reply"]


def test_identity_numbers_never_leave(make):
    client, fake = make()
    for text in ("aadhaar 0000 1111 2222", "PAN AAAAA0000A"):
        assert code(client.post("/api/agent", json={"text": text})) == "identity_number"
    assert not fake.sent


@pytest.mark.parametrize(
    "reply,expected",
    [
        (httpx.Response(403, json={"error": {"message": "x"}}), "provider_key"),
        (httpx.Response(429, json={"error": {"message": "x"}}), "provider_busy"),
        (httpx.Response(500, json={"error": {"message": "x"}}), "provider_unavailable"),
        (httpx.ReadTimeout("slow"), "provider_timeout"),
        ({"surprise": True}, "provider_unavailable"),
    ],
)
def test_provider_failures_are_plain_and_not_retried(make, reply, expected):
    client, fake = make(reply)
    r = client.post("/api/agent", json={"text": "income"})
    assert (r.status_code, code(r), len(fake.sent)) == (502, expected, 1)


def test_budget_stops_calls_before_they_are_sent(make):
    client, fake = make(ai_budget_inr=0.5)
    page = {"Content-Type": "application/pdf"}
    r = client.post("/api/extract?consent=true", content=b"%PDF-1.4", headers=page)
    assert (r.status_code, code(r)) == (429, "ai_budget")
    assert not fake.sent


def test_transcribe(make):
    client, fake = make({"request_id": "x", "transcript": " income ", "language_code": "ta-IN"})
    assert code(client.post("/api/transcribe", content=b"RIFFnope")) == "audio"
    assert code(client.post("/api/transcribe", content=wav(26))) == "audio"
    assert client.post("/api/transcribe", content=wav()).json() == {"text": "income"}
    assert len(fake.sent) == 1


def test_speech_text_comes_from_the_rules(make):
    client, fake = make({"request_id": "x", "audios": ["SUQz"]})
    r = client.post("/api/speak", json={"service_id": "income", "lang": "en"})
    assert r.content == b"ID3"
    assert "Documents still needed" in json.loads(fake.sent[0].content)["text"]


def test_extract_needs_consent_and_a_signed_job(make):
    job = {"job_id": "job-1", "status": "completed", "usage": {}}
    result = {"name": "Meena Ravi", "x": 1}
    client, fake = make(
        {"job_id": "job-1", "run_id": "r", "status": "pending"},
        job | {"created_at": "t", "updated_at": "t"},
        job | {"type": "extract", "result": result, "annotations": {}, "version": 1},
    )
    page = {"Content-Type": "application/pdf"}
    data = b"%PDF-1.4"
    assert code(client.post("/api/extract", content=data, headers=page)) == "consent"
    fake_type = client.post("/api/extract?consent=true", content=b"MZ", headers=page)
    assert code(fake_type) == "file_type"
    token = client.post("/api/extract?consent=true", content=data, headers=page).json()["token"]
    forged = {"token": "job-2." + token.split(".")[1]}
    assert code(client.post("/api/extract/result", json=forged)) == "unknown_job"
    done = client.post("/api/extract/result", json={"token": token}).json()
    assert done["fields"] == {"name": "Meena Ravi"}


def test_ledger_never_records_text(make, tmp_path):
    client, _ = make(chat("hello"))
    client.post("/api/agent", json={"text": "private words"})
    row = json.loads((tmp_path / "usage.jsonl").read_text())
    assert set(row) == {"at", "op", "inr"} and row["inr"] > 0


def test_fees_come_from_the_official_list(make):
    client, fake = make(
        chat("", ("official_info", {"query": "income certificate"})),
        chat("The charge is 60 rupees."),
    )
    out = client.post("/api/agent", json={"text": "What is the fee for income?", "lang": "en"})
    assert out.json()["reply"] == "The charge is 60 rupees."
    result = json.loads(json.loads(fake.sent[1].content)["messages"][-1]["content"])
    assert result["matches"][0]["service_charge"] == "60"
    assert result["read_live"] is False


def test_reply_is_put_back_into_the_screen_language(make):
    client, _ = make(
        chat("Please bring the salary certificate."), chat("சம்பளச் சான்றிதழ் கொண்டு வரவும்.")
    )
    out = client.post("/api/agent", json={"text": "what next", "lang": "ta"}).json()
    assert out["reply"] == "சம்பளச் சான்றிதழ் கொண்டு வரவும்."


def test_say_speaks_whole_sentences_and_no_id_numbers(make):
    audio = {"request_id": "r", "audios": ["SUQz"]}
    client, fake = make(audio)
    long = "This is one sentence. " * 30
    assert client.post("/api/say", json={"text": long, "lang": "en"}).content == b"ID3"
    sent = json.loads(fake.sent[0].content)
    assert len(sent["text"]) <= 420 and sent["text"].endswith(".")
    bad = client.post("/api/say", json={"text": "1234 5678 9012", "lang": "en"})
    assert bad.status_code == 422
    locked, _ = make(address="10.0.0.9", demo_access_code="x")
    assert locked.post("/api/say", json={"text": "hi"}).status_code == 403


def test_official_endpoints_use_the_dated_copy_when_offline(make):
    client, _ = make()
    income = client.get("/api/official/income")
    assert income.headers["cache-control"].startswith("public")
    assert income.json()["live"] is False and income.json()["rows"][0]["service_charge"] == "60"
    assert len(client.get("/api/official").json()["rows"]) > 200
    assert client.get("/api/official/nope").status_code == 404
