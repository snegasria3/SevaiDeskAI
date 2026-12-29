"""What is kept from the reading of a page, above all the number on an Aadhaar."""

import json

import pytest

from backend.agent import Runner, Turn
from backend.catalogue import services
from backend.vision import is_aadhaar, read_look, read_portrait

FOUND = '{"found": false}'
INVENTED = "234123412346"  # Right check digit, no real card.


def look(kind: str, number: str):
    return read_look(FOUND, json.dumps({"kind": kind, "fields": {"aadhaar": number}}))


@pytest.mark.parametrize("number", [INVENTED, "2341 2341 2346", "2341-2341-2346"])
def test_a_whole_aadhaar_number_is_kept(number):
    assert look("aadhaar", number).fields.aadhaar == INVENTED


@pytest.mark.parametrize(
    "number",
    ["234123412345", "XXXX XXXX 2346", "9341 2341 2341 2346", "1341 2341 2346", "", "2341"],
)
def test_a_doubtful_number_is_left_out(number):
    assert look("aadhaar", number).fields.aadhaar == ""


def test_other_papers_give_no_number():
    assert look("birth_certificate", INVENTED).fields.aadhaar == ""


def test_the_check_digit_finds_every_single_wrong_digit():
    for i, right in enumerate(INVENTED):
        for wrong in "0123456789":
            if wrong != right:
                assert not is_aadhaar(INVENTED[:i] + wrong + INVENTED[i + 1 :])


def test_the_age_questions_say_what_answers_them():
    asked = {q.id: q for q in services()["pan-new"].questions}
    minor, born = asked["minor"], asked["born-after"]
    assert minor.known_by and minor.known_by.under == 18
    assert born.known_by and born.known_by.since == "2023-10-01"


def test_a_checklist_answer_carries_its_official_source():
    turn = Turn.model_validate({"text": "new pan", "missing_details": ["mobile", "email"]})
    runner = Runner(turn, None)  # type: ignore[arg-type]
    runner.run("open_service", '{"service_id": "pan-new"}')
    assert [s["title"] for s in runner.sources.values()] == ["Protean"]


def test_missing_details_are_names_only():
    with pytest.raises(ValueError):
        Turn.model_validate({"text": "hi", "missing_details": ["9000000001"]})


def page(kind, title="", **fields):
    return read_look(FOUND, json.dumps({"kind": kind, "title": title, "fields": fields}))


@pytest.mark.parametrize(
    "kind, title, fields, wanted",
    [
        ("other", "Unique Identification Authority of India", {}, "aadhaar"),
        ("address_proof", "Government of India", {"aadhaar": INVENTED}, "aadhaar"),
        ("other", "Notice of the meeting", {}, "other"),
        ("birth_certificate", "Birth certificate", {}, "birth_certificate"),
    ],
)
def test_the_heading_or_the_number_says_what_a_paper_is(kind, title, fields, wanted):
    assert page(kind, title, **fields).kind == wanted


def test_an_aadhaar_letter_gives_the_mobile_number_and_email():
    fields = page("aadhaar", mobile="90000 00001", email="meena@example.com").fields
    assert (fields.mobile, fields.email) == ("9000000001", "meena@example.com")
    assert page("aadhaar", mobile="12345").fields.mobile == ""


def test_a_head_outside_the_photo_is_not_used():
    inside = {"photo": [100, 50, 900, 950], "head": [300, 200, 600, 600], "people": 1}
    assert read_portrait(json.dumps(inside)).head == (0.3, 0.2, 0.6, 0.6)
    outside = {**inside, "photo": [700, 700, 990, 990]}
    assert read_portrait(json.dumps(outside)).head is None
    assert read_portrait("I see a man").photo is None
