"""The agent beside a portal's form. Nothing here reaches the network."""

import json

import httpx
import pytest

from .test_api import UPLOAD, chat, final, make  # noqa: F401

BOXES = [{"id": 1, "label": "Native place"}, {"id": 2, "label": "Shop name"}]
DETAILS = [{"key": "village", "name": "Village or town"}]
TURN = {"text": "Fill this for Lakshmi", "lang": "en", "form_open": True}
EXTENSION = "chrome-extension://dadkfbdigmbakfoohhmgobeomffncnkl"


def judged(yes):
    return {
        "model": "sarvam-prism",
        "answers": {"p0": {"type": "noul", "noul": yes}},
        "usage": {"input_tokens": 9, "output_tokens": 0},
    }


def test_match_keeps_only_known_boxes_and_details(make):  # noqa: F811
    rows = [
        {"box": 1, "detail": "village"},
        {"box": 2, "detail": "password"},
        {"box": 9, "detail": "village"},
        "nonsense",
    ]
    sure = judged(0.95)
    client, _ = make(chat("", ("match_boxes", {"matches": rows})), sure)
    r = client.post("/api/match", json={"boxes": BOXES, "details": DETAILS})
    assert r.json() == {"matches": [{"id": 1, "key": "village", "sure": True}]}


@pytest.mark.parametrize(
    ("answer", "wanted"),
    [
        (0.1, []),
        (0.6, [{"id": 1, "key": "village", "sure": False}]),
        (None, [{"id": 1, "key": "village", "sure": False}]),
    ],
)
def test_a_second_model_checks_each_match(make, answer, wanted):  # noqa: F811
    second = judged(answer) if answer else httpx.Response(503)
    rows = [{"box": 1, "detail": "village"}]
    client, _ = make(chat("", ("match_boxes", {"matches": rows})), second)
    r = client.post("/api/match", json={"boxes": BOXES, "details": DETAILS})
    assert r.json() == {"matches": wanted}


@pytest.mark.parametrize("text", ["Submit it now", "இதைச் சமர்ப்பி"])
def test_submit_needs_the_operators_own_words(make, text):  # noqa: F811
    client, _ = make(chat("", ("submit_form", {})))
    actions = client.post("/api/desk", json={**TURN, "text": text}).json()["actions"]
    assert [a["type"] for a in actions] == ["submit_form"]


def test_match_has_no_place_for_a_value(make):  # noqa: F811
    client, fake = make()
    details = [{**DETAILS[0], "value": "Omalur"}]
    r = client.post("/api/match", json={"boxes": BOXES, "details": details})
    assert r.status_code == 422 and not fake.sent and "Omalur" not in r.text


def test_desk_chooses_and_fills_in_one_step(make):  # noqa: F811
    calls = [("choose_customer", {"name_english": "Lakshmi"}), ("fill_form", {})]
    client, _ = make(chat("", *calls))
    actions = client.post("/api/desk", json=TURN).json()["actions"]
    assert [a["type"] for a in actions] == ["choose_customer", "fill_form"]


@pytest.mark.parametrize(
    "call",
    [
        ("submit_form", {}),
        ("run_job", {"name": "A job nobody recorded"}),
        ("set_detail", {"key": "village", "value": "Salem"}),
        ("set_detail", {"key": "password", "value": "Lakshmi"}),
        ("open_official_site", {"service": "zzz qqq"}),
        ("fill_form", {"press": "Submit"}),
    ],
)
def test_desk_refuses_what_it_may_not_do(make, call):  # noqa: F811
    client, _ = make(chat("Working on it.", call))
    turn = {**TURN, "missing_details": [{"key": "village", "name": "Village"}]}
    assert client.post("/api/desk", json=turn).json()["actions"] == []


def test_desk_takes_a_detail_only_from_the_operators_words(make):  # noqa: F811
    client, _ = make(chat("", ("set_detail", {"key": "taluk", "value": "Omalur"})))
    turn = {
        **TURN,
        "text": "The taluk is Omalur",
        "missing_details": [{"key": "taluk", "name": "Taluk"}],
    }
    actions = client.post("/api/desk", json=turn).json()["actions"]
    assert actions == [{"type": "set_detail", "key": "taluk", "value": "Omalur"}]


def test_desk_writes_into_a_box_with_a_hidden_number(make):  # noqa: F811
    calls = [
        ("set_detail", {"key": "box:b4", "value": "#1"}),
        ("set_detail", {"key": "box:b9", "value": "#1"}),
    ]
    client, _ = make(chat("", *calls))
    turn = {
        **TURN,
        "text": "his phone should be #1",
        "can_write": [{"key": "box:b4", "name": "Mobile number"}],
    }
    actions = client.post("/api/desk", json=turn).json()["actions"]
    assert actions == [{"type": "set_detail", "key": "box:b4", "value": "#1"}]


def test_desk_drops_a_reply_in_the_wrong_language(make):  # noqa: F811
    client, _ = make(chat("The form is filled.", ("fill_form", {})))
    r = client.post("/api/desk", json={**TURN, "lang": "ta"}).json()
    assert r["reply"] == "" and r["actions"]


def test_desk_opens_the_form_itself(make):  # noqa: F811
    call = ("open_official_site", {"service": "new PAN card"})
    client, _ = make(chat("", call), chat("", call))
    for state in ("TN", "KA"):
        turn = {**TURN, "text": "open the PAN site", "state": state}
        (action,) = client.post("/api/desk", json=turn).json()["actions"]
        assert action["service"] == "pan-new" and action["label"]["en"] == "New PAN"
        assert action["url"].startswith("https://")


def test_desk_opens_the_portal_of_the_operators_own_state(make):  # noqa: F811
    call = ("open_official_site", {"service": "income certificate"})
    client, _ = make(chat("", call), chat("", call), chat("Opening.", call))
    urls = []
    for state in ("TN", "KA", "NL"):
        turn = {**TURN, "text": "open the income certificate site", "state": state}
        actions = client.post("/api/desk", json=turn).json()["actions"]
        urls.append([(a["url"], a["service"]) for a in actions])
    # Nagaland's portal did not open when it was checked, so nothing is opened there.
    assert urls == [
        [("https://www.tnesevai.tn.gov.in/", "income")],
        [("https://sevasindhu.karnataka.gov.in/", "")],
        [],
    ]


def test_desk_refuses_identity_numbers(make):  # noqa: F811
    client, fake = make()
    r = client.post("/api/desk", json={**TURN, "text": "aadhaar 1234 5678 9012"})
    assert r.status_code == 422 and not fake.sent


def test_only_our_extension_may_call(make):  # noqa: F811
    client, _ = make(chat("", ("match_boxes", {"matches": []})))
    body = {"boxes": BOXES, "details": DETAILS}
    for origin in ("chrome-extension://" + "a" * 32, "https://example.com", "null"):
        r = client.post("/api/match", json=body, headers={"Origin": origin})
        assert r.status_code == 403
    r = client.post("/api/match", json=body, headers={"Origin": EXTENSION})
    assert r.status_code == 200


def test_the_id_follows_from_the_key_in_the_manifest():
    import base64
    import hashlib

    from backend.config import ROOT
    from backend.main import EXTENSION as allowed

    manifest = json.loads((ROOT / "frontend/extension/manifest.json").read_text("utf-8"))
    digest = hashlib.sha256(base64.b64decode(manifest["key"])).hexdigest()[:32]
    assert allowed == "chrome-extension://" + "".join(chr(97 + int(c, 16)) for c in digest)


def test_agent_hands_over_only_after_the_differences(make):  # noqa: F811
    paper = {**UPLOAD, "kind": "address_proof", "read": True}
    body = {"text": "apply now", "lang": "en", "uploads": [paper]}
    differs = {"field": "name", "role": "applicant", "reason": "value", "file_ids": ["f1"]}
    for turn, wanted in ((body, True), ({**body, "mismatches": [differs]}, False)):
        client, _ = make(chat("", ("hand_to_portal", {})), chat("Please look at this."))
        r = client.post("/api/agent", json=turn)
        assert r.status_code == 200
        assert ({"type": "hand_to_portal"} in final(r)["actions"]) is wanted
