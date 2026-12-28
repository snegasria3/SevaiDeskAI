"""The PAN questions, the rule search, and the checks on a reply."""

import json

from backend.catalogue import services
from backend.checks import unsupported_figures
from backend.passages import find_passages
from backend.rules import evaluate, valid_answers
from backend.tests.test_api import chat, make  # noqa: F401
from scripts.evaluate import results


def needed(answers):
    states = evaluate(services()["pan-new"], answers, [], [])["requirements"]
    return {s["id"]: s["status"] for s in states}


def test_an_adult_is_never_asked_about_2023():
    pan = services()["pan-new"]
    assert valid_answers(pan, {"minor": False}) == {"minor": False, "born-after": False}
    # Even a contradictory answer left over from before cannot count.
    assert valid_answers(pan, {"minor": False, "born-after": True})["born-after"] is False
    assert evaluate(pan, {"minor": False}, [], [])["unanswered"] == []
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
