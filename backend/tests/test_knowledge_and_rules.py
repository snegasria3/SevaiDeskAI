import pytest

from backend.catalogue import categories, services
from backend.rules import PreparedFile, evaluate, holds, valid_answers
from backend.search import find_services, find_tool


def status(service_id, answers=None, files=(), done=(), conflicts=0):
    result = evaluate(services()[service_id], answers or {}, list(files), list(done), conflicts)
    return result, {r["id"]: r["status"] for r in result["requirements"]}


def pdf(requirement, size=100_000):
    return PreparedFile(
        requirement_id=requirement,
        mime="application/pdf",
        bytes=size,
        pages=1,
        width=None,
        height=None,
    )


def photo(requirement="photo", **changes):
    facts = {"mime": "image/jpeg", "bytes": 30_000, "width": 130, "height": 170} | changes
    return PreparedFile(requirement_id=requirement, **facts)


def test_catalogue_is_complete_and_honest():
    assert len(services()) == 50
    assert len(categories()) == 10
    assert {s.category for s in services().values()} == {c["id"] for c in categories()}
    for s in services().values():
        assert s.official_url.startswith("https://"), s.id
        if s.coverage == "directory_only":
            assert not s.requirements and not s.questions, s.id
        else:
            assert s.sources and s.requirements, s.id


def test_unanswered_is_never_treated_as_no():
    node = {"q": "salaried", "eq": True}
    assert holds(node, {}) is None
    assert holds(node, {"salaried": False}) is False
    assert holds({"any": [node, {"q": "b", "eq": True}]}, {"b": True}) is True
    assert holds({"all": [node, {"q": "b", "eq": True}]}, {"b": False}) is False
    assert holds({"all": [node, {"q": "b", "eq": True}]}, {"b": True}) is None


def test_income_conditions():
    _, s = status("income")
    assert s["salary"] == s["land-details"] == s["trade"] == "question"
    _, s = status("income", {"salaried": True, "land": False})
    assert (s["salary"], s["land-details"], s["trade"]) == ("missing", "not_needed", "question")


def test_income_becomes_ready_only_when_everything_is_settled():
    answers = {"salaried": False, "land": False, "business": False}
    files = [photo(), pdf("address"), pdf("pan"), pdf("declaration")]
    assert status("income", answers, files)[0]["state"] == "partial"
    assert status("income", answers, files, ["houses"], 1)[0]["state"] == "partial"
    assert status("income", {}, files, ["houses"])[0]["state"] == "partial"
    assert status("income", answers, files, ["houses"])[0]["state"] == "ready"


@pytest.mark.parametrize("size,expected", [(200_000, "done"), (200_001, "fix")])
def test_size_boundary(size, expected):
    assert status("income", files=[pdf("pan", size)])[1]["pan"] == expected


@pytest.mark.parametrize(
    "change", [{"bytes": 50_001}, {"bytes": 20_479}, {"width": 131}, {"mime": "image/png"}]
)
def test_exam_photo_must_be_exact(change):
    assert status("tnpsc-group4", files=[photo()])[1]["photo"] == "done"
    assert status("tnpsc-group4", files=[photo(**change)])[1]["photo"] == "fix"


def test_closed_exam_is_never_plain_ready():
    s = services()["tnpsc-group4"]
    answers = {q.id: False for q in s.questions}
    files = [photo(), photo("signature", bytes=15_000, width=230, height=75)]
    result, _ = status("tnpsc-group4", answers, files, ["otr"])
    assert s.window_status == "closed"
    assert result["state"] == "ready_historical"


def test_lost_and_damaged_mark_sheets_need_different_papers():
    lost = status("duplicate-sslc", {"case": "lost"})[1]
    damaged = status("duplicate-sslc", {"case": "damaged"})[1]
    assert lost["police"] == "missing" and lost["damaged"] == "not_needed"
    assert damaged["police"] == "not_needed" and damaged["damaged"] == "missing"


def test_invented_answers_are_dropped():
    s = services()["duplicate-sslc"]
    assert valid_answers(s, {"case": "stolen", "admin": True}) == {}
    assert valid_answers(services()["income"], {"salaried": "yes"}) == {}


def test_directory_service_is_unsupported():
    s = next(s for s in services().values() if s.coverage == "directory_only")
    assert status(s.id)[0]["state"] == "unsupported"


@pytest.mark.parametrize(
    "text,first",
    [
        ("வருமான சான்றிதழ் வேண்டும்", "income"),
        ("income certificate venum", "income"),
        ("சாதி சான்றிதழ்", "community"),
        ("first graduate certificate", "first-graduate"),
        ("TNPSC group 4", "tnpsc-group4"),
        ("REV-103", "income"),
    ],
)
def test_search(text, first):
    assert find_services(text)[0].id == first


def test_vague_or_unknown_search_does_not_guess():
    assert len(find_services("pension")) > 1
    assert find_services("qwerty zxcv") == []
    assert find_services("8 passport size photos") == []


def test_tool_search():
    assert find_tool("இந்த PDF-ஐ 200 KB ஆக்கு") == {"tool": "compress", "target_kb": 200}
    assert find_tool("photo 50kb") == {"tool": "photo", "target_kb": 50}
    assert find_tool("A4 sheet passport photo") == {"tool": "sheet"}
    assert find_tool("income certificate") is None
