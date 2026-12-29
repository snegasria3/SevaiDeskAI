"""The PAN questions, the rule search, and the checks on a reply."""

import json

import pytest
from pydantic import ValidationError

from backend.agent import Runner, Turn
from backend.catalogue import services
from backend.checks import unsupported_figures, without_list
from backend.passages import find_passages
from backend.rules import evaluate, valid_answers
from backend.tests.test_api import chat, make  # noqa: F401
from scripts.evaluate import results


def needed(answers):
    states = evaluate(services()["pan-new"], answers, [], [])["requirements"]
    return {s["id"]: s["status"] for s in states}


def test_an_adult_is_never_asked_about_2023():
    pan = services()["pan-new"]
    grown = {"has-pan": False, "minor": False, "free-epan": False}
    assert valid_answers(pan, grown) == {**grown, "born-after": False}
    # Even a contradictory answer left over from before cannot count.
    assert valid_answers(pan, {"minor": False, "born-after": True})["born-after"] is False
    assert evaluate(pan, grown, [], [])["unanswered"] == []
    papers = needed({"minor": False})
    assert {k for k, v in papers.items() if v == "missing"} == {
        "identity",
        "address",
        "dob",
        "photo",
        "signature",
    }


def test_children_need_their_own_birth_proof_and_a_parents_papers():
    after = needed({"minor": True, "born-after": True})
    assert {k for k, v in after.items() if v == "missing"} == {
        "minor-aadhaar", "guardian", "birth-only", "photo", "signature"}  # fmt: skip
    before = needed({"minor": True, "born-after": False})
    assert before["dob"] == "missing" and before["birth-only"] == "not_needed"
    assert needed({"minor": True})["dob"] == "question"
    assert needed({"born-after": True})["birth-only"] == "question"


def test_rule_search_on_the_fixed_questions():
    rows = results()
    assert sum(good for good, _, _ in rows) >= 0.95 * len(rows), [r for r in rows if not r[0]]


def test_every_found_rule_names_its_official_page():
    for p in find_passages("Aadhaar birth proof for new PAN"):
        assert p.source["url"] in {s.url for s in p.service.sources}


def test_figures_must_come_from_somewhere():
    seen = '{"service_charge": "60", "days": "15", "saved": "10/04/2023"}'
    assert unsupported_figures("The charge is ₹60 and it takes 15 days.", seen) == []
    assert unsupported_figures("The charge is Rs. 75.", seen) == ["75"]
    assert unsupported_figures("கட்டணம் ₹120, 15 நாட்கள்.", seen) == ["120"]
    assert unsupported_figures("Updated 2023-04-10. 3 papers are ready.", seen) == []


def ask(client, text, **more):
    r = client.post("/api/agent", json={"text": text, "lang": "en", **more})
    events = [json.loads(line) for line in r.text.splitlines()]
    return events, events[-1]


def test_the_agent_answers_from_rules_and_shows_the_source(make):  # noqa: F811
    client, fake = make(
        chat("", ("search_rules", {"question": "Is Aadhaar date of birth proof for new PAN?"})),
        chat("No. Aadhaar is not accepted as proof of date of birth."),
    )
    _, done = ask(client, "Is Aadhaar enough for birth date?", service_id="pan-new")
    assert done["sources"][0]["url"].startswith("https://tinpan.proteantech.in/")
    told = json.loads(fake.sent[1].content)["messages"][-1]["content"]
    assert "Aadhaar is not accepted" in told


def test_a_proof_answer_without_evidence_is_looked_up(make):  # noqa: F811
    client, fake = make(
        chat("Yes, Aadhaar is enough."),
        chat("Aadhaar is not accepted as proof of date of birth for a new PAN."),
    )
    events, done = ask(client, "Is Aadhaar enough for birth date?", service_id="pan-new")
    assert any(e.get("tool") == "search_rules" and e["status"] == "done" for e in events)
    assert "not accepted" in done["reply"]
    assert done["sources"]
    sent = json.loads(fake.sent[1].content)["messages"][-1]["content"]
    assert "Reviewed rules:" in sent and "Aadhaar is not accepted" in sent


def test_an_invented_fee_is_caught_and_corrected(make):  # noqa: F811
    client, _ = make(chat("The fee is ₹499."), chat("I do not have a confirmed fee."))
    events, done = ask(client, "What is the fee?")
    assert done["reply"] == "I do not have a confirmed fee."
    assert {"check_reply"} == {e["tool"] for e in events if e["type"] == "tool"}


def test_an_invented_fee_said_twice_is_never_shown(make):  # noqa: F811
    client, _ = make(chat("The fee is ₹499."), chat("It is ₹499."))
    _, done = ask(client, "What is the fee?")
    assert "499" not in done["reply"] and "official site" in done["reply"]


def test_a_difference_is_answered_with_the_rule_of_that_service():
    found = find_passages("The name does not match Aadhaar", "pan-new")
    assert "must be written as on Aadhaar" in found[0].text
    assert "instructions-form_93" in found[0].source["url"]
    found = find_passages("date of birth is different in two papers", "income")
    assert "CAN registration" in found[0].text


def test_a_fee_is_found_only_when_asked_for():
    fees = [p.text for p in find_passages("What is the fee for a new PAN?") if p.title == "Fee"]
    assert any("Rs 107" in t for t in fees)
    assert all(p.title != "Fee" for p in find_passages("Which address proof for a new PAN?"))


def opened(answers=None, **more):
    turn = {"text": "x", "service_id": "pan-new", "answers": answers or {}, **more}
    return Runner(Turn.model_validate(turn), None).describe()  # type: ignore[arg-type]


def test_questions_come_before_papers():
    state = opened()
    assert state["open_questions"][0] == "has-pan"
    assert isinstance(state["requirements"], str)
    done = opened({"has-pan": False, "minor": False, "free-epan": False})
    assert done["open_questions"] == []
    assert any(r["id"] == "photo" for r in done["requirements"])
    # Papers that are here already need a place, so the list is given with them.
    paper = {"id": "f1", "mime": "image/jpeg", "bytes": 9}
    assert isinstance(opened(uploads=[paper])["requirements"], list)


def test_a_second_pan_is_stopped_with_the_official_reason():
    state = opened({"has-pan": True})
    assert "illegal" in state["stopped"]["why"]
    assert state["stopped"]["instead"] == services()["pan-correction"].label_en
    assert "stopped" not in opened({"has-pan": True}, later=["stop-has-pan"])


def test_a_question_that_was_set_aside_is_not_open():
    assert opened(later=["has-pan"])["open_questions"][0] == "minor"


def test_what_was_set_aside_can_only_name_questions():
    with pytest.raises(ValidationError):
        Turn.model_validate({"text": "x", "later": ["value|name|Kavitha Murugan"]})


def test_every_service_on_offer_asks_something_first():
    for s in services().values():
        if s.requirements and s.window_status != "closed":
            assert s.questions, s.id


def test_every_reason_to_stop_names_an_official_page():
    for s in services().values():
        ids = {x.id for x in s.sources}
        for q in s.questions:
            for n in q.notes:
                assert set(n.source_ids) <= ids
                assert not n.service or services()[n.service].requirements


def test_the_points_of_a_reply_do_not_repeat_the_card():
    said = "Aadhaar covers identity. For the rest you need:\n- Birth certificate\n- Photo\n1. Sign"
    assert without_list(said) == "Aadhaar covers identity."
    assert without_list("Aadhaar covers identity: yes.") == "Aadhaar covers identity: yes."
    assert without_list("- Photo\n- Signature") == ""
