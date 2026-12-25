"""Record only non-sensitive review states, never field values or identifiers from evidence."""

import sqlite3
from typing import Literal

from pydantic import ConfigDict, Field, TypeAdapter

from .catalogue import Label, Record, SourceRef
from .settings import ROOT


class Item(Record):
    id: str = Field(pattern=r"^[a-z]+$")
    label: Label


class Guide(Record):
    service: Literal["tn-rev-103"]
    sources: list[str] = Field(min_length=1)
    items: list[Item] = Field(min_length=1)


class Entry(Record):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: int = Field(ge=1)
    item: str
    state: Literal["unknown", "available", "missing", "not_applicable"]


def load_guide():
    folder = ROOT / "knowledge"
    guide = Guide.model_validate_json((folder / "income_review.json").read_bytes())
    sources = TypeAdapter(list[SourceRef]).validate_json((folder / "sources.json").read_bytes())
    refs = {s.id: s for s in sources if s.retrieved_at and s.verification == "page_checked"}
    if len({item.id for item in guide.items}) != len(guide.items) or not all(
        i in refs for i in guide.sources
    ):
        raise ValueError("Invalid review source or duplicate checklist item")
    return guide, [refs[i] for i in guide.sources]


class ReviewStore:
    def __init__(self):
        self.guide, self.refs = load_guide()
        self.db = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False)
        self.db.execute(
            "CREATE TABLE marks (job TEXT, item TEXT, state TEXT, PRIMARY KEY(job,item))"
        )

    def discard(self, job_id: str):
        self.db.execute("DELETE FROM marks WHERE job=?", (job_id,))

    def update(self, job_id: str, entry: Entry):
        if entry.item not in {i.id for i in self.guide.items}:
            raise ValueError("Unknown evidence item")
        self.db.execute(
            "INSERT OR REPLACE INTO marks VALUES(?,?,?)", (job_id, entry.item, entry.state)
        )

    def read(self, job_id: str):
        states = dict(self.db.execute("SELECT item,state FROM marks WHERE job=?", (job_id,)))
        return [
            {"id": item.id, "label": item.label, "state": states.get(item.id, "unknown")}
            for item in self.guide.items
        ]
