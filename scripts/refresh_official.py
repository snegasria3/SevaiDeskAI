"""Saves what the official pages say today, after a person has reviewed the checklists.

The app compares live pages with this file and warns when they differ. Do not run it just
to silence a warning: read the changed page and update knowledge/services first.
"""

import json
from concurrent.futures import ThreadPoolExecutor

from backend.catalogue import services
from backend.official import LIST_URL, SAVED, Official, fingerprint, now, read_list


def main() -> None:
    official = Official()
    listing = read_list(official.fetch(LIST_URL).text)
    urls = sorted({s.url for x in services().values() for s in x.sources} - {LIST_URL})

    def state(url: str) -> str:
        pdf = url.lower().endswith(".pdf")
        try:
            first = fingerprint(official.fetch(url, pdf))
            return first if first == fingerprint(official.fetch(url, pdf)) else ""
        except Exception as error:
            print("Could not read", url, type(error).__name__)
            return ""

    with ThreadPoolExecutor(6) as pool:
        states = dict(zip(urls, pool.map(state, urls), strict=True))
    data = {"saved_at": now(), **listing, "sources": {u: s for u, s in states.items() if s}}
    SAVED.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Saved {len(listing['rows'])} services and {len(data['sources'])} of {len(urls)} pages")


if __name__ == "__main__":
    main()
