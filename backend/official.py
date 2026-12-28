"""Reads official government pages at request time.

The reviewed checklists stay in knowledge/services. This module adds what the official
sites say right now: fees and papers from the e-Sevai service list, whether the pages we
reviewed have changed, and notice links. Only addresses already in our files are opened.
"""

import hashlib
import json
import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from functools import lru_cache
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx

from .catalogue import KNOWLEDGE, Fee, Service

log = logging.getLogger("uvicorn.error")

LIST_URL = "https://www.tnesevai.tn.gov.in/Pages/ServiceList.aspx"
SAVED = KNOWLEDGE / "official.json"
FRESH = 3600  # Seconds before a page is read again.
RETRY = 60  # Seconds before a failed page is tried again.
MAX_PAGE = 4_000_000
NOTICE = re.compile(
    r"notif|bulletin|admit|apply|application|registration|last date|schedule|corrigendum|"
    r"extension|prospectus|user manual|guideline|அறிவிப்பு|விண்ணப்ப|பதிவு|வழிகாட்டி",
    re.I,
)
SAFE_HOST = re.compile(
    r"(^|\.)(gov\.in|nic\.in|s3waas\.gov\.in|ibps\.in|tneaonline\.org|crstn\.org)$"
)

# Our service id -> names used in the official e-Sevai list.
ROWS: dict[str, list[str]] = {
    "community": ["Community Certificate"],
    "income": ["Income Certificate"],
    "nativity": ["Nativity Certificate"],
    "first-graduate": ["First Graduate Certificate"],
    "legal-heir": ["Legal Heir Certificate"],
    "agri-income": ["Agricultural Income Certificate"],
    "old-age": ["Indira Gandhi National Old Age Pension Scheme (IGNOPS)"],
    "widow-pension": ["Destitute Widow Pension Scheme (DWPS)"],
    "deserted-pension": ["Destitute Deserted Woman Pension Scheme (DDWPS)"],
    "unmarried-pension": ["Unmarried Women Pension Scheme (UWPS)"],
    "disability-pension": ["Differently Abled Pension Scheme (DAPS)"],
    "birth": ["Printing of Birth Certificate"],
    "death": ["CRS-Death Registration", "Printing of Death Certificate"],
    "ration-new": ["Application for New Ration Card"],
    "ration-correction": [
        "Addition of New Family Member in Ration Card",
        "Removal of Family Member in Ration Card",
        "Change of Address in Ration Card",
        "Family Head Member Change",
    ],
    "ec": ["Issuance of Encumbrance Certificate", "EC Download"],
    "certified-copy": ["Issuance of Certified Copies", "CC Download"],
    "employment-new": ["Application for Registration"],
    "employment-renew": ["Application for Renewal"],
    "employment-update": ["Application for profile updation"],
    "trade": ["Renewal of trade license"],
    "farmer-registration": ["Farmer Registration Form"],
}


def clean(text: str) -> str:
    return " ".join(text.split())


class Page(HTMLParser):
    """Collects visible text, table rows and links from one HTML page."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text: list[str] = []
        self.rows: list[list[str]] = []
        self.links: list[tuple[str, str]] = []
        self.hidden = 0
        self.cell: list[str] | None = None
        self.link: tuple[str, list[str]] | None = None

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.hidden += 1
        elif tag == "tr":
            self.rows.append([])
        elif tag in {"td", "th"} and self.rows:
            self.cell = []
        elif tag == "a":
            self.link = (dict(attrs).get("href") or "", [])

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.hidden = max(0, self.hidden - 1)
        elif tag in {"td", "th"} and self.cell is not None:
            self.rows[-1].append(clean(" ".join(self.cell)))
            self.cell = None
        elif tag == "a" and self.link:
            self.links.append((clean(" ".join(self.link[1])), self.link[0]))
            self.link = None

    def handle_data(self, data):
        if self.hidden or not data.strip():
            return
        self.text.append(data)
        if self.cell is not None:
            self.cell.append(data)
        if self.link:
            self.link[1].append(data)


def parse(html: str) -> Page:
    page = Page()
    page.feed(html)
    return page


def split_papers(text: str) -> list[str]:
    if text.strip().upper() in {"", "NA", "-"}:
        return []
    parts = re.split(r"(?:^|\s)\d{1,2}\s?[.)]\s*(?=\D)", text)
    return [p for p in (clean(x).strip(" ,;") for x in parts) if p][:25]


def read_list(html: str) -> dict[str, Any]:
    """The official table: number, department, service, manual, time, fee, charge, papers, link."""
    page = parse(html)
    rows = []
    for cells in page.rows:
        if len(cells) < 8 or not cells[0].isdigit():
            continue
        rows.append(
            {
                "department": cells[1][:120],
                "name": cells[2][:200],
                "days": "" if cells[4] in {"-", "NA"} else cells[4][:60],
                "application_fee": cells[5][:120],
                "service_charge": cells[6][:120],
                "documents": [p[:200] for p in split_papers(cells[7])],
            }
        )
    if len(rows) < 100:
        raise ValueError("The official list no longer has the expected table")
    updated = re.search(r"Last Updated\s*:?\s*(\d{2}/\d{2}/\d{4})", clean(" ".join(page.text)))
    return {"page_updated": updated.group(1) if updated else None, "rows": rows}


def fingerprint(response: httpx.Response) -> str:
    """Changes when a page's words change. Numbers are ignored: visitor counters move."""
    if "html" in response.headers.get("content-type", ""):
        words = re.sub(r"\d+", "", clean(" ".join(parse(response.text).text)))
        return "text:" + hashlib.sha256(words.encode()).hexdigest()[:20]
    seen = response.headers.get("last-modified", "") + response.headers.get("content-length", "")
    return "file:" + hashlib.sha256(seen.encode()).hexdigest()[:20] if seen else ""


@lru_cache
def saved() -> dict[str, Any]:
    return json.loads(SAVED.read_text(encoding="utf-8"))


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


class Official:
    def __init__(self, enabled: bool = True, transport: Any = None):
        self.enabled = enabled
        self.http = httpx.Client(
            timeout=httpx.Timeout(9, connect=3.5),
            follow_redirects=True,
            max_redirects=4,
            transport=transport,
            headers={"User-Agent": "Mozilla/5.0 (compatible; document-checklist)"},
        )
        self.kept: dict[str, tuple[float, Any]] = {}
        self.locks: dict[str, threading.Lock] = {}
        self.guard = threading.Lock()

    def fetch(self, url: str, headers_only: bool = False) -> httpx.Response:
        with self.http.stream("GET", url) as response:
            response.raise_for_status()
            body = b""
            for part in () if headers_only else response.iter_bytes():
                body += part
                if len(body) > MAX_PAGE:
                    raise ValueError("page too large")
            headers = {
                k: v
                for k, v in response.headers.items()
                if k in {"content-type", "last-modified", "content-length"}
            }
            if not headers_only:
                headers.pop("content-length", None)
            request = response.request
        return httpx.Response(200, content=body or None, headers=headers, request=request)

    def once(self, key: str, make) -> Any:
        """Keeps one answer for a while, so many visitors cause one official request."""
        with self.guard:
            lock = self.locks.setdefault(key, threading.Lock())
        with lock:
            until, value = self.kept.get(key, (0.0, None))
            if time.monotonic() < until:
                return value
            value, wait = None, RETRY
            for _ in range(2):  # Government sites often drop one request and answer the next.
                try:
                    value, wait = make(), FRESH
                    break
                except (httpx.HTTPError, httpx.InvalidURL, ValueError) as error:
                    log.warning("Official page failed: %s %s", key, type(error).__name__)
            self.kept[key] = (time.monotonic() + wait, value)
            return value

    def full_list(self) -> dict[str, Any]:
        live = None
        if self.enabled:
            live = self.once(
                LIST_URL,
                lambda: {**read_list(self.fetch(LIST_URL).text), "checked_at": now()},
            )
        if live:
            return {"live": True, "url": LIST_URL, **live}
        old = saved()
        return {
            "live": False,
            "url": LIST_URL,
            "page_updated": old["page_updated"],
            "rows": old["rows"],
            "checked_at": old["saved_at"],
        }

    def rows_for(self, service_id: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        wanted = {n.casefold() for n in ROWS.get(service_id, [])}
        listing = self.full_list()
        before = [r for r in saved()["rows"] if r["name"].casefold() in wanted]
        found = [r for r in listing["rows"] if r["name"].casefold() in wanted]
        return listing, [{**r, "changed": r not in before} for r in found]

    def search(self, query: str) -> list[dict[str, Any]]:
        words = [w for w in re.findall(r"\w+", query.casefold()) if len(w) > 1]
        scored = []
        for row in self.full_list()["rows"]:
            text = f"{row['name']} {row['department']}".casefold()
            hits = sum(w in text for w in words)
            if hits and hits >= len(words) / 2:
                scored.append((-hits, len(row["name"]), row))
        return [r for _, _, r in sorted(scored, key=lambda x: x[:2])[:4]]

    def source_state(self, url: str) -> str:
        """same, changed, unreachable or unknown, compared with the page we reviewed."""
        before = saved()["sources"].get(url)
        pdf = url.lower().endswith(".pdf")
        found = self.once("state " + url, lambda: fingerprint(self.fetch(url, pdf)))
        if found is None:
            return "unreachable"
        return "unknown" if not before or not found else "same" if found == before else "changed"

    def fee_state(self, fee: Fee, url: str) -> str:
        """Whether the page still prints the amount we show."""
        if not fee.quote:
            return "unknown"
        text = self.once(
            "text " + url, lambda: clean(" ".join(parse(self.fetch(url).text).text)).casefold()
        )
        if text is None:
            return "unreachable"
        # Some pages are drawn by a script, so nothing to read is not the same as changed.
        return (
            "unknown" if len(text) < 500 else "same" if fee.quote.casefold() in text else "changed"
        )

    def notices(self, url: str) -> list[dict[str, str]] | None:
        def read():
            response = self.fetch(url)
            links, seen = [], set()
            for text, href in parse(response.text).links:
                try:
                    target = urljoin(str(response.url), href.strip())
                    parts = urlsplit(target)
                except ValueError:
                    continue
                if (
                    not 18 <= len(text) <= 220
                    or "{{" in text + href
                    or not NOTICE.search(text)
                    or parts.scheme != "https"
                    or not SAFE_HOST.search(parts.hostname or "")
                    or target in seen
                    or "login" in parts.path.lower()
                    or not parts.path.strip("/")
                ):
                    continue
                seen.add(target)
                links.append({"text": text, "url": target})
            return links[:6]

        return self.once("notices " + url, read)

    def for_service(self, service: Service) -> dict[str, Any]:
        listing, rows = self.rows_for(service.id)
        result: dict[str, Any] = {
            "service_id": service.id,
            "live": listing["live"],
            "list_url": listing["url"],
            "page_updated": listing["page_updated"],
            "checked_at": listing["checked_at"],
            "rows": rows,
            "sources": [],
            "fees": ["unknown"] * len(service.fees),
            "notices": [],
            "site": "unknown",
        }
        if not self.enabled:
            return result
        result["checked_at"] = now() if listing["live"] else listing["checked_at"]
        watched = [s for s in service.sources if s.url != LIST_URL]
        with ThreadPoolExecutor(6) as pool:
            states = pool.map(lambda s: self.source_state(s.url), watched)
            links = pool.submit(self.notices, service.official_url)
            urls = {s.id: s.url for s in service.sources}
            fees = pool.map(lambda f: self.fee_state(f, urls[f.source_ids[0]]), service.fees)
            result["sources"] = [
                {"id": s.id, "state": state} for s, state in zip(watched, states, strict=True)
            ]
            result["fees"] = list(fees)
            found = links.result()
        result["site"] = "unreachable" if found is None else "ok"
        if service.coverage == "directory_only" and found:
            result["notices"] = found
            if not rows:  # Only the notices are shown, and those were read just now.
                result |= {"live": True, "checked_at": now()}
        return result
