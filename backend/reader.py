"""Reads official websites and PDFs while the operator waits, and finds the lines that answer.

There is no search engine behind this. It starts at the official pages of the open service, or at
a link the operator pasted, follows the links there that fit the question, and ranks what it read.
The lines are shown as that page's words. They never change a checklist.
"""

import io
import logging
import math
import re
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import date
from functools import lru_cache
from html.parser import HTMLParser
from typing import NamedTuple
from urllib.parse import urldefrag, urljoin, urlsplit

from pypdf import PdfReader
from pypdf.errors import PyPdfError

from .catalogue import Service, services, states
from .official import MAX_PAGE, SAFE_HOST, Official, clean
from .passages import words

log = logging.getLogger("uvicorn.error")

SECONDS = 16  # For everything together. A slow site must not hold up the talk.
MAX_PDF_PAGES = 40
PIECE = 650  # Characters. Long enough for one rule, short enough to quote.
FOLLOW = 5
OTHER_FILE = re.compile(r"\.(xlsx?|docx?|zip|rar|jpe?g|png|gif|mp4|exe|apk)$|logout|login", re.I)
DOTS = re.compile(r"[.·_\s]{6,}")
HEADINGS = {"h1", "h2", "h3", "h4", "h5", "summary", "dt"}
BLOCKS = HEADINGS | {
    "p", "li", "div", "tr", "table", "section", "article", "br", "ul", "ol", "dd", "header",
    "footer", "nav", "form", "main", "aside", "td", "th",
}  # fmt: skip


class Block(NamedTuple):
    text: str
    heading: bool
    menu: bool


class Text(HTMLParser):
    """The words of a page in blocks, so that a menu can be told from a rule."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.blocks: list[Block] = []
        self.links: list[tuple[str, str]] = []
        self.title = ""
        self.now: list[str] = []
        self.linked = 0
        self.heading = self.hidden = self.titled = 0
        self.href: str | None = None
        self.label: list[str] = []

    def flush(self) -> None:
        text = clean(" ".join(self.now))
        if text:
            menu = self.linked > len(text) * 0.6 and len(text) < 300
            self.blocks.append(Block(text, bool(self.heading), menu))
        self.now, self.linked = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript", "option"}:
            self.hidden += 1
        elif tag == "title":
            self.titled += 1
        elif tag == "a":
            self.href, self.label = dict(attrs).get("href") or "", []
        if tag in BLOCKS:
            self.flush()
            self.heading += tag in HEADINGS

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript", "option"}:
            self.hidden = max(0, self.hidden - 1)
        elif tag == "title":
            self.titled = max(0, self.titled - 1)
        elif tag == "a" and self.href is not None:
            self.links.append((clean(" ".join(self.label)), self.href))
            self.href = None
        if tag in BLOCKS:
            self.flush()
            if tag in HEADINGS:
                self.heading = max(0, self.heading - 1)

    def handle_data(self, data):
        if not data.strip() or self.hidden:
            return
        if self.titled:
            self.title += data
            return
        self.now.append(data)
        if self.href is not None:
            self.linked += len(data.strip())
            self.label.append(data)


class Page(NamedTuple):
    url: str
    title: str
    pieces: list[str]
    links: list[tuple[str, str]]
    # "pdf", or "scan" when the PDF holds pictures of pages and no text.
    form: str


class Found(NamedTuple):
    text: str
    page: Page


def pieces_of(blocks: list[Block]) -> list[str]:
    """Keeps a heading or a question with the lines under it."""
    out: list[str] = []
    head, body = "", ""
    for b in blocks:
        asks = b.text.endswith("?") and len(b.text) < 220
        if b.menu and not asks:  # In many FAQs the question itself is a link.
            continue
        starts = b.heading or asks
        if starts or len(body) + len(b.text) > PIECE:
            if body:
                out.append(f"{head} {body}".strip())
            body = ""
            if starts:
                head = b.text[:220]
                continue
        while len(b.text) > PIECE * 1.5:  # A page without blocks is cut at a sentence.
            cut = b.text.rfind(". ", 200, PIECE) + 1 or PIECE
            out.append(f"{head} {b.text[:cut]}".strip())
            b = b._replace(text=b.text[cut:].strip())
        body = f"{body} {b.text}".strip()
    if body:
        out.append(f"{head} {body}".strip())
    return out


def read_html(url: str, html: str) -> Page:
    page = Text()
    page.feed(html)
    page.flush()
    links = []
    for label, href in page.links:
        try:
            target = urldefrag(urljoin(url, href.strip())).url
        except ValueError:
            continue
        if label and allowed(target) and not OTHER_FILE.search(target):
            links.append((label[:160], target))
    return Page(url, clean(page.title)[:120], pieces_of(page.blocks), links, "html")


def read_pdf(url: str, body: bytes, until: float) -> Page:
    reader = PdfReader(io.BytesIO(body))
    if reader.is_encrypted and not reader.decrypt(""):
        return Page(url, name_of(url), [], [], "scan")
    blocks = []
    for sheet in reader.pages[:MAX_PDF_PAGES]:
        if time.monotonic() > until:
            break
        lines = [clean(DOTS.sub(" ", x)) for x in (sheet.extract_text() or "").splitlines()]
        blocks += [Block(x, False, False) for x in lines if x]
    title = clean(str((reader.metadata or {}).get("/Title") or ""))[:120] or name_of(url)
    text = sum(len(b.text) for b in blocks)
    return Page(url, title, pieces_of(blocks), [], "pdf" if text > 80 else "scan")


def name_of(url: str) -> str:
    parts = urlsplit(url)
    return (parts.path.rsplit("/", 1)[-1] or parts.hostname or url)[:120]


@lru_cache
def known_hosts() -> frozenset[str]:
    """Sites that a person already accepted as official, because our files cite them."""
    urls = [u for s in services().values() for u in (s.official_url, *(x.url for x in s.sources))]
    urls += [s.portal.url for s in states().values() if s.portal]
    return frozenset(urlsplit(u).hostname or "" for u in urls)


def allowed(url: str) -> bool:
    try:
        parts = urlsplit(url)
        host, port = parts.hostname or "", parts.port
    except ValueError:
        return False
    if parts.scheme != "https" or port not in (None, 443) or parts.username:
        return False
    return bool(SAFE_HOST.search(host)) or host in known_hosts()


def links_in(text: str) -> list[str]:
    """Links in what the operator wrote. An http link is opened as https."""
    found = [u.rstrip(".,;)'\"") for u in re.findall(r"https?://[^\s<>]+", text)]
    return [re.sub(r"^http:", "https:", u) for u in found]


class Reader:
    def __init__(self, official: Official):
        self.official = official

    def open(self, url: str, until: float) -> Page | None:
        return self.official.once("read " + url, lambda: self.fetch(url, until))

    def fetch(self, url: str, until: float) -> Page:
        """Every address on the way is checked, so a redirect cannot lead anywhere else."""
        for _ in range(5):
            if not allowed(url):
                raise ValueError("not an official site")
            with self.official.http.stream("GET", url, follow_redirects=False) as response:
                if response.is_redirect:
                    url = re.sub(r"^http:", "https:", urljoin(url, response.headers["location"]))
                    continue
                response.raise_for_status()
                body = b""
                for part in response.iter_bytes():
                    body += part
                    if len(body) > MAX_PAGE or time.monotonic() > until:
                        raise ValueError("page too large or too slow")
            if body[:1024].lstrip().startswith(b"%PDF-"):
                try:
                    return read_pdf(url, body, until)
                except (PyPdfError, KeyError, TypeError, AttributeError) as error:
                    raise ValueError("broken PDF") from error
            if "html" not in response.headers.get("content-type", "html"):
                raise ValueError("neither a page nor a PDF")
            encoding = response.charset_encoding or "utf-8"
            try:
                return read_html(url, body.decode(encoding, "replace"))
            except LookupError:
                return read_html(url, body.decode("utf-8", "replace"))
        raise ValueError("too many redirects")

    def together(self, urls: list[str], until: float) -> list[Page]:
        pool = ThreadPoolExecutor(6)
        jobs = [pool.submit(self.open, u, until) for u in urls]
        wait(jobs, timeout=max(0.1, until - time.monotonic()))
        pool.shutdown(wait=False, cancel_futures=True)
        return [p for j in jobs if j.done() and not j.cancelled() and (p := j.result())]

    def answer(
        self, question: str, terms: list[str], service: Service | None, given: list[str]
    ) -> tuple[list[Found], list[Page]]:
        """The best lines, and every page that was read for them."""
        if not self.official.enabled:
            return [], []
        until = time.monotonic() + SECONDS
        first = given or start_pages(service, question)
        pages = self.together(first, until)
        asked = weights(question, terms)
        seen = {p.url for p in pages} | set(first)
        ranked: dict[str, float] = {}
        for page in pages:
            for label, url in page.links:
                about = set(words(f"{label} {name_of(url)}"))
                score = sum(w for word, w in asked.items() if word in about)
                if score and url not in seen:
                    ranked[url] = max(score, ranked.get(url, 0))
        # A pasted link is the page that was meant, so only what it links to closely is added.
        limit = 2 if given else FOLLOW
        more = sorted(ranked, key=lambda u: -ranked[u])[:limit]
        if more and time.monotonic() < until - 3:
            pages += self.together(more, until)
        return best_lines(pages, asked, whole=bool(given)), pages


# Official sites for what people ask at a counter although no service here covers it.
OTHERS = {
    "https://www.uidai.gov.in/en/": ("aadhaar", "aadhar", "uidai", "ஆதார்"),
    "https://parivahan.gov.in/": ("driving", "vehicle", "licence", "ஓட்டுநர்", "வாகன"),
}


def start_pages(service: Service | None, question: str = "") -> list[str]:
    if not service:
        said = question.casefold()
        return [url for url, names in OTHERS.items() if any(n in said for n in names)]
    urls = [service.official_url, *(s.url for s in service.sources)]
    return [u for u in dict.fromkeys(urls) if allowed(u)][:7]


def weights(question: str, terms: list[str]) -> dict[str, float]:
    asked = dict.fromkeys(words(" ".join(terms)), 1.0)
    return asked | dict.fromkeys(words(question), 1.2)


def best_lines(
    pages: list[Page], asked: dict[str, float], whole: bool = False, limit: int = 6
) -> list[Found]:
    """BM25 over everything that was read, with at most three pieces of one page."""
    seen: set[str] = set()
    index: list[tuple[Found, Counter[str]]] = []
    for page in pages:
        for piece in page.pieces:
            if len(piece) > 30 and piece not in seen:
                seen.add(piece)
                index.append((Found(piece[:900], page), Counter(words(piece))))
    if not index:
        return []
    n = len(index)
    average = sum(c.total() for _, c in index) / n or 1
    df = Counter(w for _, c in index for w in asked.keys() & c.keys())
    scored = []
    for found, count in index:
        hit = asked.keys() & count.keys()
        if len(hit) < min(2, len(asked)):
            continue
        score = sum(
            asked[w]
            * math.log(1 + (n - df[w] + 0.5) / (df[w] + 0.5))
            * count[w]
            * 2.2
            / (count[w] + 1.2 * (0.25 + 0.75 * count.total() / average))
            for w in hit
        )
        scored.append((score * (1 + 0.15 * len(hit)), found))
    scored.sort(key=lambda x: -x[0])
    out: list[Found] = []
    for score, found in scored:
        if score < scored[0][0] * 0.35 or len(out) == limit:
            break
        if whole or sum(f.page.url == found.page.url for f in out) < 3:
            out.append(found)
    if not out and whole:  # A pasted link without a question: say what the page is about.
        return [f for f, _ in index[:limit]]
    return out


def as_source(page: Page) -> dict[str, str]:
    host = urlsplit(page.url).hostname or ""
    issuer = next(
        (
            x.issuer.split(" (")[0]
            for s in services().values()
            for x in s.sources
            if urlsplit(x.url).hostname == host
        ),
        host.removeprefix("www."),
    )
    title = f"{issuer}: {page.title}" if page.title else issuer
    return {"title": title[:140], "url": page.url, "checked": date.today().isoformat()}
