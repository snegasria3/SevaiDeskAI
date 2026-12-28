import httpx
import pytest

from backend.catalogue import Fee, services
from backend.official import (
    LIST_URL,
    RETRY,
    ROWS,
    Official,
    fingerprint,
    read_list,
    saved,
    split_papers,
)


def table(charge="60"):
    cell = "<td>{}</td>".format
    rows = "".join(
        "<tr>"
        + "".join(
            map(cell, [n, "Revenue", "Income Certificate" if n == 1 else f"S{n}", "Operator"])
        )
        + "".join(map(cell, ["15 days", "0", charge, "1.Photo 2. Address &amp; proof", "x"]))
        + "</tr>"
        for n in range(1, 121)
    )
    return f"<p>Last Updated: 10/04/2023</p><script>9.Bad</script><table>{rows}</table>"


def site(answer):
    seen = []

    def handler(request):
        seen.append(str(request.url))
        return answer(request)

    return Official(True, httpx.MockTransport(handler)), seen


def html(text):
    return httpx.Response(200, html=text)


def test_reads_the_official_table():
    out = read_list(table())
    assert out["page_updated"] == "10/04/2023" and len(out["rows"]) == 120
    assert out["rows"][0]["documents"] == ["Photo", "Address & proof"]
    with pytest.raises(ValueError):
        read_list("<p>Down for maintenance</p>")
    assert split_papers("NA") == []


def test_live_list_is_kept_and_reports_a_changed_fee():
    official, seen = site(lambda r: html(table("75")))
    _, rows = official.rows_for("income")
    assert rows[0]["service_charge"] == "75" and rows[0]["changed"]
    assert official.full_list()["live"]
    assert seen == [LIST_URL]


@pytest.mark.parametrize("answer", ["error", "changed page", "huge", "loop"])
def test_falls_back_to_the_dated_copy(answer):
    def reply(request):
        if answer == "error":
            raise httpx.ConnectTimeout("slow")
        if answer == "loop":
            return httpx.Response(302, headers={"location": LIST_URL})
        return html("x" * 4_000_001 if answer == "huge" else "<p>New design</p>")

    official, seen = site(reply)
    out = official.full_list()
    assert out["live"] is False and out["checked_at"] == saved()["saved_at"]
    tries = len(seen)
    official.full_list()
    assert len(seen) == tries and RETRY >= 60


def test_source_state():
    url = next(u for u in saved()["sources"] if not u.endswith(".pdf"))
    official, _ = site(lambda r: html("<p>Different words</p>"))
    assert official.source_state(url) == "changed"
    official, _ = site(lambda r: httpx.Response(503))
    assert official.source_state(url) == "unreachable"
    assert Official(True, httpx.MockTransport(lambda r: html("hi"))).source_state(
        "https://a.in/"
    ) == ("unknown")
    a, b = (httpx.Response(200, html=f"<p>Visitors {n}</p>") for n in (1, 2))
    assert fingerprint(a) == fingerprint(b)


def test_notices_are_only_safe_official_links():
    page = """
    <a href="/files/notice.pdf">Notification for the 2027 examination</a>
    <a href="https://evil.example/notification">Notification for the 2027 examination</a>
    <a href="javascript:alert(1)">Application form download page</a>
    <a href="/users/login">Application registration login page</a>
    <a href="http://upsc.gov.in/x">Notification on an unprotected page</a>
    <a href="/{{x}}">Notification {{template}} text here</a>
    <a href="/contact">Contact details of the office</a>"""
    official, _ = site(lambda r: html(table() if "esevai" in str(r.url) else page))
    out = official.for_service(services()["upsc-cse"])
    assert out["notices"] == [
        {
            "text": "Notification for the 2027 examination",
            "url": "https://upsc.gov.in/files/notice.pdf",
        }
    ]


def test_every_mapped_name_is_in_the_official_list():
    names = {r["name"] for r in saved()["rows"]}
    assert set(ROWS) <= set(services())
    assert all(n in names for wanted in ROWS.values() for n in wanted)


@pytest.mark.parametrize(
    "page,want",
    [
        ("The fee is Rs.107/- for each form. " * 20, "same"),
        ("The fee is Rs.120/- for each form. " * 20, "changed"),
        ("Loading", "unknown"),
        (None, "unreachable"),
    ],
)
def test_a_reviewed_fee_is_checked_on_its_page(page, want):
    fee = Fee(label_en="Fee", label_ta="கட்டணம்", inr=107, quote="Rs.107/-", source_ids=["x"])
    official, _ = site(lambda r: html(page) if page else httpx.Response(503))
    assert official.fee_state(fee, "https://www.example.gov.in/fee") == want
    unread = fee.model_copy(update={"quote": None})
    assert official.fee_state(unread, "https://www.example.gov.in/fee") == "unknown"
