"""Reading official websites and PDFs live. Every site here is invented and answers from memory."""

import httpx
import pytest

from backend.agent import Runner, Turn
from backend.catalogue import services
from backend.official import Official
from backend.reader import Reader, allowed, links_in, pieces_of, read_html

FAQ = "https://tinpan.proteantech.in/faqs/pan/faq-pan-procedure.html"
PAGE = """<title>PAN help</title><nav><a href="/time.html">Processing time</a>
<a href="https://evil.example/time">Processing time days</a><a href="/other.html">Careers</a></nav>
<h2>Who are we</h2><p>We print cards for the tax department in many cities of the country.</p>"""
TIME = """<title>Processing time</title><a href="#q">How many days does it take?</a>
<p>The card is sent within fifteen working days after the papers are received.</p>
<script>var days = "ninety working days";</script>"""


def pdf(text: str) -> bytes:
    """The smallest PDF with one line of text."""
    stream = f"BT /F1 12 Tf 40 700 Td ({text}) Tj ET".encode()
    parts = [
        b"<</Type/Catalog/Pages 2 0 R>>",
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
        b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R"
        b"/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>",
        b"<</Length %d>>stream\n%s\nendstream" % (len(stream), stream),
    ]
    out, at = b"%PDF-1.4\n", []
    for i, part in enumerate(parts, 1):
        at.append(len(out))
        out += b"%d 0 obj%s endobj\n" % (i, part)
    start = len(out)
    out += b"xref\n0 5\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % a for a in at)
    return out + b"trailer<</Size 5/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % start


def web(pages):
    seen = []

    def answer(request):
        url = str(request.url)
        seen.append(url)
        found = pages.get(url)
        if found is None:
            return httpx.Response(404)
        if isinstance(found, httpx.Response):
            return found
        kind = "application/pdf" if isinstance(found, bytes) else "text/html; charset=utf-8"
        return httpx.Response(200, content=found, headers={"content-type": kind})

    return Official(True, httpx.MockTransport(answer)), seen


def test_it_follows_the_link_that_fits_and_quotes_the_page():
    pan = services()["pan-new"]
    official, seen = web({FAQ: PAGE, "https://tinpan.proteantech.in/time.html": TIME})
    found, pages = Reader(official).answer(
        "How many days does a card take?", ["processing", "time"], pan, [FAQ]
    )
    assert "fifteen working days" in found[0].text
    assert "How many days" in found[0].text
    assert found[0].page.url.endswith("/time.html")
    assert not any("ninety" in f.text for f in found)
    assert not any("evil" in u or "other" in u for u in seen)


def test_it_reads_a_pdf():
    url = "https://www.tnesevai.tn.gov.in/manual.pdf"
    line = "The fee for a second copy of the certificate is sixty rupees at every counter in Salem"
    official, _ = web({url: pdf(line)})
    found, pages = Reader(official).answer("fee for a second copy", [], None, [url])
    assert pages[0].form == "pdf"
    assert "sixty rupees" in found[0].text


def test_a_pdf_of_pictures_and_a_broken_one_are_not_read_as_text():
    good, bad = ("https://a.tn.gov.in/scan.pdf", "https://a.tn.gov.in/broken.pdf")
    official, _ = web({good: pdf(""), bad: b"%PDF-1.4 nothing else"})
    _, pages = Reader(official).answer("fee", [], None, [good, bad])
    assert [p.form for p in pages] == ["scan"]


@pytest.mark.parametrize(
    "url",
    [
        "http://www.tn.gov.in/a",
        "https://gov.in.evil.example/a",
        "https://tn.gov.in@evil.example/",
        "https://www.tn.gov.in:8443/",
        "https://127.0.0.1/",
        "file:///etc/passwd",
        "https://example.com/",
    ],
)
def test_only_official_sites_are_opened(url):
    assert not allowed(url)


def test_a_redirect_cannot_leave_the_official_sites():
    start = "https://www.tn.gov.in/go"
    away = httpx.Response(302, headers={"location": "https://evil.example/secret"})
    official, seen = web({start: away, "https://evil.example/secret": "<p>secret words here</p>"})
    found, pages = Reader(official).answer("secret words", [], None, [start])
    assert (found, pages) == ([], [])
    assert all("evil" not in u for u in seen)


def test_a_menu_is_not_a_rule():
    page = read_html(
        "https://www.tn.gov.in/",
        "<ul><li><a href='/a'>Fees and charges</a></li></ul><p>Fees are paid at the counter.</p>",
    )
    assert page.pieces == ["Fees are paid at the counter."]
    assert pieces_of([]) == []


def test_links_are_found_in_a_message():
    said = "see http://www.tn.gov.in/a.pdf, and (https://b.gov.in/x)."
    assert links_in(said) == ["https://www.tn.gov.in/a.pdf", "https://b.gov.in/x"]


def runner(official, **turn):
    return Runner(Turn.model_validate(turn), official)


def test_the_agent_cites_what_it_read_and_refuses_other_sites():
    official, seen = web({FAQ: TIME})
    r = runner(official, text=f"read this {FAQ}", service_id="pan-new")
    said = r.run("read_official", '{"question": "how many days", "words": ["days", "working"]}')
    assert "fifteen working days" in said["found"][0]["says"]
    assert FAQ in r.sources
    r = runner(official, text="read https://example.com/pan-offers", service_id="pan-new")
    before = len(seen)
    assert "error" in r.run("read_official", '{"question": "offers"}')
    assert len(seen) == before


def test_without_live_reading_it_says_that_nothing_was_found():
    r = runner(Official(False), text="how long?", service_id="pan-new")
    assert r.run("read_official", '{"question": "how long"}')["found"] == []
