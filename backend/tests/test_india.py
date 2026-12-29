"""Ten languages and every state. Nothing here reaches the network."""

import json
from typing import get_args

import pytest

from backend.catalogue import services, states
from backend.checks import unsupported_figures, without_questions
from backend.languages import NAMES, Lang, other_script, wrong_language
from backend.search import find_services
from backend.tests.test_api import chat, make, wav  # noqa: F401

SAYS = {
    "ta": "வருமானச் சான்றிதழுக்கு இந்த ஆவணங்கள் தேவை.",
    "en": "These papers are needed for the income certificate.",
    "hi": "आय प्रमाण पत्र के लिए ये कागज़ चाहिए।",
    "te": "ఆదాయ ధృవీకరణ పత్రానికి ఈ పత్రాలు అవసరం.",
    "kn": "ಆದಾಯ ಪ್ರಮಾಣಪತ್ರಕ್ಕೆ ಈ ದಾಖಲೆಗಳು ಬೇಕು.",
    "ml": "വരുമാന സർട്ടിഫിക്കറ്റിന് ഈ രേഖകൾ വേണം.",
    "mr": "उत्पन्नाच्या दाखल्यासाठी ही कागदपत्रे लागतात.",
    "bn": "আয়ের শংসাপত্রের জন্য এই কাগজপত্র দরকার।",
    "gu": "આવકના દાખલા માટે આ કાગળો જોઈએ.",
    "pa": "ਆਮਦਨ ਸਰਟੀਫਿਕੇਟ ਲਈ ਇਹ ਕਾਗਜ਼ ਚਾਹੀਦੇ ਹਨ।",
}


def test_each_language_is_known_by_its_letters():
    assert set(SAYS) == set(NAMES) == set(get_args(Lang))
    for lang, text in SAYS.items():
        assert not wrong_language(text, lang), lang
        for other in SAYS:
            # Hindi and Marathi share their letters.
            if other != lang and {other, lang} != {"hi", "mr"}:
                assert wrong_language(text, other), (lang, other)


def test_only_foreign_letters_mean_that_speech_was_misheard():
    assert other_script(SAYS["te"], "ta") and other_script(SAYS["ta"], "kn")
    assert not other_script("PAN card வேணும்", "ta")
    assert not other_script("आय प्रमाण पत्र।", "hi")
    # In English mode people may speak any language.
    assert not any(other_script(text, "en") for text in SAYS.values())


def test_kannada_heard_as_telugu_is_heard_again(make):  # noqa: F811
    client, fake = make(
        {"request_id": "x", "language_code": "te-IN", "transcript": SAYS["te"]},
        {"request_id": "x", "language_code": "kn-IN", "transcript": SAYS["kn"]},
    )
    r = client.post("/api/transcribe?language=kn", content=wav())
    assert r.json() == {"text": SAYS["kn"]}
    assert b"kn-IN" in fake.sent[1].content


def test_other_digits_and_full_stops_are_understood():
    assert unsupported_figures("शुल्क ₹१०७ है।", '{"rupees": 107}') == []
    assert unsupported_figures("शुल्क ₹४९९ है।", '{"rupees": 107}') == ["499"]
    assert without_questions("हो गया। और कौन?") == "हो गया।"


def test_states_and_their_services():
    assert len(states()) == 36
    assert all(s.state in (None, "TN") for s in services().values())
    assert [s.id for s in find_services("income certificate", state="TN")][0] == "income"
    assert find_services("income certificate", state="KA") == []
    assert find_services("new pan", state="KA")[0].id == "pan-new"


def test_the_free_search_keeps_to_the_state(make):  # noqa: F811
    client, _ = make()
    found = client.post("/api/search", json={"text": "income certificate", "state": "KL"}).json()
    assert found["services"] == []
    listed = client.get("/api/services").json()["states"]
    assert {"id", "en", "ta", "lang", "portal", "checked"} == set(listed[0])


@pytest.mark.parametrize("state", ["KA", "NL"])
def test_the_agent_never_uses_the_rules_of_another_state(make, state):  # noqa: F811
    client, fake = make(
        chat(
            "",
            ("find_service", {"query": "income certificate"}),
            ("open_service", {"service_id": "income"}),
            ("search_rules", {"question": "Which papers for an income certificate?"}),
            ("official_info", {"query": "income certificate"}),
        ),
        chat("There is no checked list for your state yet. Please use its own portal."),
    )
    r = client.post("/api/agent", json={"text": "income certificate", "lang": "en", "state": state})
    done = json.loads(r.text.splitlines()[-1])
    assert done["actions"] == []
    asked = json.loads(fake.sent[1].content)["messages"]
    told = [json.loads(m["content"]) for m in asked if m["role"] == "tool"]
    found, opened, rules, info = told
    assert found["matches"] == [] and "error" in opened
    assert rules["found"] == [] and info["matches"] == []
    urls = [s["url"] for s in done["sources"]]
    assert urls == (["https://sevasindhu.karnataka.gov.in/"] if state == "KA" else [])
    assert states()[state].en in asked[0]["content"]


def test_a_reply_in_hindi(make):  # noqa: F811
    client, fake = make(chat("Which service do you need?"), chat(SAYS["hi"]))
    r = client.post("/api/agent", json={"text": "नमस्ते", "lang": "hi"})
    assert json.loads(r.text.splitlines()[-1])["reply"] == SAYS["hi"]
    assert "simple Hindi" in json.loads(fake.sent[0].content)["messages"][0]["content"]
