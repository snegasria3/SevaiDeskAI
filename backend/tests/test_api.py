import io
import json
import wave
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import catalogue
from backend.config import Settings
from backend.ledger import Ledger
from backend.main import create_app
from backend.official import Official
from backend.sarvam import Sarvam

BASE = "http://localhost"
HEADERS = {"Origin": BASE, "X-SevaiDesk": "1"}


class FakeSarvam:
    """Answers HTTP calls from a queue, so no test can reach the network."""

    def __init__(self, *replies, by_model=None):
        self.replies = list(replies)
        # Calls at the same time arrive in any order, so these answers belong to a model.
        self.by_model = by_model or {}
        self.sent = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.sent.append(request)
        own = self.by_model.get(json.loads(request.content)["model"]) if self.by_model else None
        reply = (own or self.replies).pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, httpx.Response) else httpx.Response(200, json=reply)


def chat(content: str | None = "", *calls):
    tools = [
        {"id": f"c{i}", "type": "function", "function": {"name": n, "arguments": json.dumps(a)}}
        for i, (n, a) in enumerate(calls)
    ]
    message = {"role": "assistant", "content": content, "tool_calls": tools or None}
    choice = {"index": 0, "finish_reason": "tool_calls" if tools else "stop", "message": message}
    usage = {"prompt_tokens": 100, "completion_tokens": 1, "total_tokens": 2}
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

    def build(*replies, address="127.0.0.1", key="test", by_model=None, **settings):
        config = Settings(
            _env_file=None,  # type: ignore[call-arg]
            sarvam_api_key=key,
            usage_file=tmp_path / "usage.jsonl",
            **settings,
        )
        fake = FakeSarvam(*replies, by_model=by_model)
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


def events(response):
    return [json.loads(line) for line in response.text.splitlines()]


def final(response):
    return events(response)[-1]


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
    assert client.get("/api/health", headers=OWN).json()["ai"] == "live"
    # On Vercel the caller can look local. A key set there by mistake still serves nobody.
    client, fake = make()
    assert client.get("/api/health").json()["ai"] == "live"
    monkeypatch.setenv("VERCEL", "1")
    assert client.get("/api/health").json()["ai"] == "off"
    assert code(client.post("/api/agent", json=ask)) == "accounts_unavailable"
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
    r = final(client.post("/api/agent", json={"text": "income, father gets salary"}))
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
    r = final(client.post("/api/agent", json=body))
    assert r["actions"] == []
    assert not any(x["ok"] for x in r["log"])


def test_agent_always_ends_with_an_answer(make):
    client, fake = make(*[chat("", ("check_readiness", {}))] * 4, chat("Three papers are missing."))
    r = client.post("/api/agent", json={"text": "loop", "service_id": "income", "lang": "en"})
    assert final(r)["reply"] == "Three papers are missing."
    assert [json.loads(x.content)["tool_choice"] for x in fake.sent] == ["auto"] * 4 + ["none"]


def test_empty_model_answer_falls_back_to_the_rules(make):
    client, fake = make(chat("\n"), chat(""))
    body: dict[str, Any] = {"text": "what is left", "service_id": "income", "lang": "en"}
    differs = {"field": "date_of_birth", "role": "applicant", "reason": "value", "file_ids": []}
    body["mismatches"] = [differs]
    reply = final(client.post("/api/agent", json=body))["reply"]
    assert "Documents still needed" in reply
    assert "do not agree on: date of birth" in reply
    # The second try goes to the model that does not think first.
    # The second try must not spend everything on thinking again.
    assert json.loads(fake.sent[0].content)["reasoning_effort"] == "low"
    assert json.loads(fake.sent[1].content)["reasoning_effort"] == "none"


def test_empty_model_answer_gets_words_from_a_second_try(make):
    client, _ = make(chat(""), chat("Send the salary certificate next."))
    body = {"text": "what is left", "service_id": "income", "lang": "en"}
    reply = final(client.post("/api/agent", json=body))["reply"]
    assert reply == "Send the salary certificate next."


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


def test_dictation_is_tidied_and_falls_back(make):
    tidy = {
        "request_id": "x",
        "model": "dictate-v1-2026-11-05",
        "transcript": "um income certificate",
        "text": "Income certificate",
        "corrections": [],
        "usage": {"audio_duration_s": 1, "words": 2},
    }
    plain = {"request_id": "x", "transcript": "income", "language_code": "ta-IN"}
    client, fake = make(tidy, httpx.Response(503), plain)
    assert client.post("/api/transcribe?tidy=true", content=wav()).json()["text"] == (
        "Income certificate"
    )
    assert client.post("/api/transcribe?tidy=true", content=wav()).json() == {"text": "income"}
    assert [r.url.path for r in fake.sent][-1] == "/speech-to-text"


def test_tamil_heard_as_telugu_is_heard_again_as_tamil(make):
    # What happened when a first-time user spoke Tamil on a phone.
    wrong, right = "ఎన్నెన్న documents తేవప్పుడు?", "என்னென்ன documents தேவைப்படும்?"
    plain = {"request_id": "x", "language_code": "te-IN"}
    tidy = {
        "request_id": "x",
        "model": "dictate-v1-2026-11-05",
        "corrections": [],
        "usage": {"audio_duration_s": 1, "words": 2},
    }
    client, fake = make(
        {**plain, "transcript": wrong},
        {**plain, "transcript": right},
        {**tidy, "transcript": wrong, "text": wrong},
        {**tidy, "transcript": right, "text": right},
    )
    for path in ("/api/transcribe", "/api/transcribe?tidy=true"):
        assert client.post(path, content=wav()).json() == {"text": right}
    assert [b"ta-IN" in r.content for r in fake.sent] == [False, True, False, True]


PHOTO = {"content": b"\xff\xd8\xffphoto", "headers": {"Content-Type": "image/jpeg"}}


def reads(fields, kind="aadhaar"):
    return chat(json.dumps({**SEEN, "kind": kind, "fields": fields}))


def test_two_models_read_a_page_and_only_agreed_numbers_are_kept(make):
    client, fake = make(
        by_model={
            "deepseekv4.1-flash-1214": [reads({"mobile": "9000000001"})],
            "glm5.3-flash": [reads({"mobile": "9000000007", "district": "Salem"})],
        }
    )
    seen = client.post("/api/read?consent=true", **PHOTO).json()
    # One wrong digit would call somebody else, so the number is asked for instead.
    assert seen["fields"]["mobile"] == ""
    assert seen["fields"]["district"] == "Salem"
    assert seen["second"]["mobile"] == "9000000007"
    sent = [json.loads(r.content) for r in fake.sent]
    assert sorted(b["model"] for b in sent) == ["deepseekv4.1-flash-1214", "glm5.3-flash"]


@pytest.mark.parametrize("empty", ["deepseekv4.1-flash-1214", "glm5.3-flash"])
def test_a_model_that_says_nothing_does_not_hide_the_other(make, empty):
    models = ("deepseekv4.1-flash-1214", "glm5.3-flash")
    client, _ = make(
        by_model={m: [chat("") if m == empty else reads({"name": "Kavitha"})] for m in models}
    )
    seen = client.post("/api/read?consent=true", **PHOTO).json()
    assert (seen["kind"], seen["fields"]["name"]) == ("aadhaar", "Kavitha")


def test_an_empty_first_look_is_tried_with_the_other_model(make):
    client, _ = make(
        by_model={
            "deepseekv4.1-flash-1214": [chat(""), chat("")],
            "glm5.3-flash": [reads({"name": "Kavitha"})],
        }
    )
    seen = client.post("/api/look?consent=true", **PHOTO).json()
    assert (seen["kind"], seen["fields"]["name"]) == ("aadhaar", "Kavitha")


def test_a_name_in_tamil_letters(make):
    client, fake = make(
        {"request_id": "x", "transliterated_text": "லட்சுமி", "source_language_code": "en-IN"}
    )
    r = client.post("/api/tamil-name", json={"consent": True, "name": "Lakshmi"})
    assert r.json() == {"name": "லட்சுமி"}
    assert client.post("/api/tamil-name", json={"name": "Lakshmi"}).status_code == 422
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
    assert final(out)["reply"] == "The charge is 60 rupees."
    result = json.loads(json.loads(fake.sent[1].content)["messages"][-1]["content"])
    assert result["matches"][0]["service_charge"] == "60"
    assert result["read_live"] is False


def test_reply_is_put_back_into_the_screen_language(make):
    client, _ = make(
        chat("Please bring the salary certificate."), chat("சம்பளச் சான்றிதழ் கொண்டு வரவும்.")
    )
    out = final(client.post("/api/agent", json={"text": "what next", "lang": "ta"}))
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
    stranger, _ = make(address="10.0.0.9")
    assert stranger.post("/api/say", json={"text": "hi"}).status_code == 403


def test_official_endpoints_use_the_dated_copy_when_offline(make):
    client, _ = make()
    income = client.get("/api/official/income")
    assert income.headers["cache-control"].startswith("public")
    assert income.json()["live"] is False and income.json()["rows"][0]["service_charge"] == "60"
    assert len(client.get("/api/official").json()["rows"]) > 200
    assert client.get("/api/official/nope").status_code == 404


UPLOAD = {"id": "f1", "mime": "image/jpeg", "bytes": 1000}


def test_agent_streams_steps_and_waits_for_the_browser(make):
    client, fake = make(chat("", ("read_documents", {})))
    out = events(client.post("/api/agent", json={"text": "check these", "uploads": [UPLOAD]}))
    assert [e["type"] for e in out] == ["model", "tool", "tool", "done"]
    assert out[1]["status"] == "running" and out[2]["status"] == "done"
    assert out[0]["model"] == "sarvam-105b" and "inr" in out[0]
    assert out[-1]["actions"] == [{"type": "read_documents", "file_ids": ["f1"]}]
    assert len(fake.sent) == 1  # It stops until the readings arrive.


def test_agent_goes_on_from_what_the_browser_did(make):
    client, fake = make(
        chat("", ("prepare_file", {"file_id": "f1", "requirement_id": "salary-certificate"})),
        chat("Placed the salary certificate."),
    )
    needed = client.get("/api/services/income").json()["requirements"]
    salary = next(r["id"] for r in needed if "salary" in r["id"])
    fake.replies[0] = chat("", ("prepare_file", {"file_id": "f1", "requirement_id": salary}))
    body = {
        "lang": "en",
        "service_id": "income",
        "uploads": [{**UPLOAD, "kind": "salary_certificate", "read": True}],
        "observations": [{"did": "read_documents", "file_id": "f1"}],
    }
    out = final(client.post("/api/agent", json=body))
    assert out["actions"][0]["requirement_id"] == salary
    assert "browser reports" in json.loads(fake.sent[0].content)["messages"][-1]["content"]
    assert client.post("/api/agent", json={"lang": "en"}).status_code == 422


def test_agent_is_told_what_differs_by_kind_and_not_by_id(make):
    client, fake = make(chat("The date of birth differs."))
    body = {
        "lang": "en",
        "text": "done",
        "uploads": [{**UPLOAD, "kind": "address_proof", "read": True}],
        "mismatches": [
            {"field": "date_of_birth", "role": "applicant", "reason": "value", "file_ids": ["f1"]}
        ],
    }
    assert client.post("/api/agent", json=body).status_code == 200
    workspace = json.loads(fake.sent[0].content)["messages"][1]["content"]
    [difference] = json.loads(workspace.removeprefix("Workspace: "))["differences"]
    assert difference["papers"] == ["address_proof"]
    assert "file_ids" not in difference


@pytest.mark.parametrize(
    "service,field,said",
    [
        ("pan-new", "name", "Aadhaar"),
        ("income", "name", "CAN"),
        ("mark-sheet", "name", "do not say"),
        (None, "name", "do not say"),
    ],
)
def test_agent_is_told_the_official_rule_for_a_difference(make, service, field, said):
    if service == "mark-sheet":
        service = next(s.id for s in catalogue.services().values() if not s.matching)
    client, fake = make(chat("ok"))
    differs = {"field": field, "role": "applicant", "reason": "spelling", "file_ids": ["f1"]}
    body = {
        "text": "is this ok?",
        "service_id": service,
        "uploads": [{**UPLOAD, "read": True}],
        "mismatches": [differs],
    }
    assert client.post("/api/agent", json=body).status_code == 200
    workspace = json.loads(fake.sent[0].content)["messages"][1]["content"]
    [difference] = json.loads(workspace.removeprefix("Workspace: "))["differences"]
    assert said in difference["official_rule"]


def test_a_failure_in_the_middle_is_reported_in_the_stream(make):
    client, _ = make(chat("", ("find_service", {"query": "income"})), httpx.Response(429))
    out = client.post("/api/agent", json={"text": "income"})
    assert out.status_code == 200
    assert final(out) == {"type": "error", "code": "provider_busy"}


SEEN = {
    "found": True,
    "papers": [[[900, 200], [900, 800], [100, 800], [100, 200]]],
    "text_top": "right",
    "kind": "salary_certificate",
    "title": "SALARY CERTIFICATE",
    "legible": True,
    "cut_off": False,
    "fields": {"name": "Kavitha Murugan", "date_of_birth": None},
}


def test_look_finds_turns_and_names_a_page(make):
    client, fake = make(*[chat("```json\n" + json.dumps(SEEN) + "\n```")] * 2)
    photo = {"content": b"\xff\xd8\xffphoto", "headers": {"Content-Type": "image/jpeg"}}
    assert code(client.post("/api/look", **photo)) == "consent"
    r = client.post("/api/look?consent=true", **photo)
    seen = r.json()
    assert seen["papers"][0][:2] == [[0.1, 0.2], [0.9, 0.2]]
    assert (seen["turns"], seen["kind"]) == (3, "salary_certificate")
    assert seen["fields"]["name"] == "Kavitha Murugan"
    assert json.loads(r.headers["x-used"])[0]["op"] == "vision"
    assert "Kavitha" not in r.headers["x-used"]
    assert json.loads(fake.sent[0].content)["model"] == "deepseekv4.1-flash-1214"


@pytest.mark.parametrize(
    "corners",
    [
        None,
        "all",
        [[0, 0], [1, 1]],
        [[100, 100], [900, 900], [900, 100], [100, 900]],  # crossed
        [[100, 100], [120, 100], [120, 120], [100, 120]],  # tiny
        [[100, 100], [5000, 100], [900, 900], [100, 900]],  # outside
    ],
)
def test_an_unusable_crop_is_dropped(make, corners):
    client, _ = make(*[chat(json.dumps({**SEEN, "papers": [corners]}))] * 2)
    photo = {"content": b"\xff\xd8\xffphoto", "headers": {"Content-Type": "image/jpeg"}}
    assert client.post("/api/look?consent=true", **photo).json()["papers"] == []


def test_both_sides_of_a_card_are_kept_and_one_bad_detail_drops_alone(make):
    front, back = ([[50, y], [950, y], [950, y + 380], [50, y + 380]] for y in (80, 540))
    fields = {"name": "Kavitha", "father_name": "Murugan", "district": "Salem", "pincode": "12"}
    answer = {**SEEN, "papers": [front, back], "side": "both", "fields": fields}
    client, _ = make(*[chat(json.dumps(answer))] * 2)
    photo = {"content": b"\xff\xd8\xffphoto", "headers": {"Content-Type": "image/jpeg"}}
    seen = client.post("/api/look?consent=true", **photo).json()
    assert [p[0][1] for p in seen["papers"]] == [0.08, 0.54]
    assert seen["side"] == "both"
    assert (seen["fields"]["district"], seen["fields"]["pincode"]) == ("Salem", "")


def test_a_page_that_nobody_could_read_is_reported(make):
    """It used to appear as "Paper", and then every proof was still missing."""
    client, _ = make(*[chat("I cannot help with that")] * 3)
    assert code(client.post("/api/look?consent=true", **PHOTO)) == "provider_unread"
    client, _ = make(*[chat("")] * 2)
    assert code(client.post("/api/read?consent=true", **PHOTO)) == "provider_unread"


def test_name_judgement_is_a_hint_with_consent(make):
    answer = {"model": "sarvam-prism", "answers": {"p0": {"type": "noul", "noul": 0.93}}}
    client, _ = make({**answer, "usage": {"input_tokens": 9, "output_tokens": 0}})
    pairs = [{"id": "x", "a": "Kavitha M", "b": "Kavitha Murugan"}]
    assert client.post("/api/judge", json={"pairs": pairs}).status_code == 422
    r = client.post("/api/judge", json={"pairs": pairs, "consent": True})
    assert r.json() == {"same": {"x": 0.93}}


def test_customer_note_is_translated(make):
    client, fake = make({"request_id": "r", "translated_text": "आय", "source_language_code": "en"})
    body = {"service_id": "income", "language": "hi", "answers": {"salaried": True}}
    r = client.post("/api/note", json=body)
    assert r.json()["text"] == "आय" and r.json()["papers"] > 0
    assert json.loads(fake.sent[0].content)["target_language_code"] == "hi-IN"
    free = client.post("/api/note", json={**body, "language": "en"}).json()["text"]
    assert free.startswith("Income Certificate\n- ") and len(fake.sent) == 1


OWN = {"X-Sarvam-Key": "sk_test_own_key_123456"}


def test_own_key_works_without_a_server_key_and_is_not_kept(make, tmp_path):
    client, _ = make(key="")
    assert client.get("/api/health", headers=OWN).json()["ai"] == "live"
    assert client.get("/api/health").json()["ai"] == "off"
    assert code(client.post("/api/key")) == "provider_key"


def test_own_key_pays_for_its_own_calls(make, tmp_path):
    client, fake = make(chat("Ready."), {"object": "list", "data": []}, ai_budget_inr=0)
    assert client.get("/api/health").json()["ai"] == "budget"
    r = client.post("/api/agent", json={"text": "hello there", "lang": "en"}, headers=OWN)
    assert final(r)["reply"] == "Ready."
    assert client.post("/api/key", headers=OWN).json() == {"ok": True}
    assert {x.headers["api-subscription-key"] for x in fake.sent} == {OWN["X-Sarvam-Key"]}
    assert not (tmp_path / "usage.jsonl").exists()
    assert OWN["X-Sarvam-Key"] not in r.text + str(r.headers)


def test_a_wrong_own_key_is_explained(make):
    client, _ = make(httpx.Response(403), key="test")
    assert code(client.post("/api/key", headers=OWN)) == "provider_key"


def test_the_reply_never_asks_beside_the_question_on_the_screen(make):
    opened = chat("", ("open_service", {"service_id": "pan-new"}))
    said = "Sure, a new PAN. It needs proof of identity. Is the applicant under 18 years old?"
    client, fake = make(opened, chat(said))
    history = [{"who": "you", "text": "vanakkam"}, {"who": "ai", "text": "Hello!"}]
    turn = {"text": "i need to apply new pan", "lang": "en", "history": history}
    r = final(client.post("/api/agent", json=turn))
    assert r["reply"] == "Sure, a new PAN. It needs proof of identity."
    # The earlier conversation goes along, so a short answer keeps its meaning.
    assert [m["content"] for m in json.loads(fake.sent[0].content)["messages"][2:5]] == [
        "vanakkam",
        "Hello!",
        "i need to apply new pan",
    ]


def test_a_reply_that_is_only_an_extra_question_becomes_a_statement(make):
    opened = chat("", ("open_service", {"service_id": "pan-new"}))
    client, _ = make(opened, chat("Is the applicant a child?"))
    r = final(client.post("/api/agent", json={"text": "new pan", "lang": "en"}))
    assert r["reply"] == "Okay, New PAN."
    client, _ = make(chat("Does the family own any houses?"))
    turn = {
        "text": "",
        "lang": "en",
        "service_id": "income",
        "observations": [{"did": "read_documents", "file_id": "f1"}],
        "uploads": [{**UPLOAD, "read": True}],
    }
    r = final(client.post("/api/agent", json=turn))
    assert r["reply"] == "I have read the papers."


def test_a_letter_has_marks_and_blanks_but_no_invented_figures(make):
    drafted = (
        "From: {name}\n{ Street }\n**Subject**: Passbook\nMy account 45871236 is lost. {today}"
    )
    client, fake = make(chat(drafted))
    r = client.post("/api/letter", json={"about": "lost bank passbook", "lang": "en"})
    assert r.json()["text"] == (
        "From: {name}\n__________\nSubject: Passbook\nMy account __________ is lost. {today}"
    )
    assert "tools" not in json.loads(fake.sent[0].content)


def test_a_letter_request_with_an_id_number_is_refused(make):
    client, fake = make()
    r = client.post("/api/letter", json={"about": "my aadhaar 1234 5678 9012", "lang": "en"})
    assert r.status_code == 422 and not fake.sent


def test_school_letter_uses_a_fixed_provider_topic(make):
    draft = "Please let me know when the certificate will be available."
    client, fake = make(chat(draft))
    result = client.post(
        "/api/letter",
        json={"about": "Private School Details", "format": "school-transfer", "lang": "en"},
    )
    assert result.json()["text"] == draft
    sent = json.loads(fake.sent[0].content)
    assert "Private School Details" not in str(sent)
    assert sent["messages"][-1]["content"].endswith("collect a transfer certificate.")


def test_the_agent_starts_jobs_and_shows_the_register_without_seeing_it(make):
    client, fake = make(
        chat(None, ("open_tool", {"tool": "idcard"}), ("show_applications", {"shelf": "todo"})),
        chat("Send me the photo and the name."),
    )
    out = final(client.post("/api/agent", json={"text": "make an id card", "lang": "en"}))
    assert [a["type"] for a in out["actions"]] == ["open_tool", "show_applications"]
    assert "right under your reply" in fake.sent[1].content.decode()


def test_a_promise_without_a_tool_call_gets_one_more_try(make):
    client, fake = make(
        chat("I am starting the card now. Send the photo."),
        chat(None, ("open_tool", {"tool": "newcard"})),
        chat("Send one photo and the name."),
    )
    out = final(client.post("/api/agent", json={"text": "a card for my worker", "lang": "en"}))
    assert [a["type"] for a in out["actions"]] == ["open_tool"]
    assert "No tool was called" in fake.sent[1].content.decode()
    # A plain answer promises nothing and is left alone.
    client, fake = make(chat("You are welcome."))
    assert final(client.post("/api/agent", json={"text": "thanks", "lang": "en"}))["reply"]
    assert len(fake.sent) == 1


def test_a_tamil_letter_with_marks_counts_as_tamil(make):
    text = "அனுப்புநர்\n{name}\n{address}\n{mobile}\nபொருள்: விடுப்பு\nதேதி: {today}\n{name}"
    client, _ = make(chat(text))
    done = client.post("/api/letter", json={"about": "பள்ளி விடுப்பு", "lang": "ta"})
    assert done.status_code == 200 and "{address}" in done.json()["text"]


def test_the_model_gets_the_accepted_papers_with_a_service(make):
    client, fake = make(
        chat(None, ("open_service", {"service_id": "pan-new"})), chat("The list is open.")
    )
    final(client.post("/api/agent", json={"text": "new pan", "lang": "en"}))
    assert "any_one_of" in fake.sent[1].content.decode()


def test_a_pasted_link_is_opened_before_the_answer(make):
    client, fake = make(
        chat("The official page says two photos."),
        chat("", ("read_official", {"question": "photo", "words": ["photo"]})),
        chat("I could not open that page. Please check it."),
    )
    link = "https://www.tnesevai.tn.gov.in/help"
    said = {"lang": "en", "text": f"what does {link} say about photos?"}
    out = final(client.post("/api/agent", json=said))
    assert [x["tool"] for x in out["log"]] == ["read_official"]
    assert "could not open" in out["reply"]
    assert "did not look this up" in json.loads(fake.sent[1].content)["messages"][-1]["content"]


def test_after_reading_papers_the_model_does_not_think_long(make):
    client, fake = make(chat("The Aadhaar is read."))
    paper = {**UPLOAD, "kind": "aadhaar", "read": True}
    seen = [{"did": "read_documents", "file_id": "f1"}]
    body = {"lang": "en", "service_id": "pan-new", "uploads": [paper], "observations": seen}
    assert final(client.post("/api/agent", json=body))["reply"] == "The Aadhaar is read."
    assert json.loads(fake.sent[0].content)["reasoning_effort"] == "none"
