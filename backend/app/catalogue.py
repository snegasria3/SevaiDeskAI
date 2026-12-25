from datetime import date
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter

from .settings import ROOT


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SourceRef(Record):
    id: str
    url: HttpUrl
    authority: str
    section: str = Field(min_length=1)
    retrieved_at: date | None
    verification: Literal["page_checked", "pending"]


class Label(Record):
    ta: str = Field(min_length=1)
    en: str = Field(min_length=1)


class ServiceSpec(Record):
    id: str
    code: str
    name: Label
    note: Label
    support_level: Literal["guidance_only", "unverified"]
    portal_mode: Literal["link_only"]
    source_ids: list[str] = Field(min_length=1)
    # Block all executable rules until the rule evaluator and provenance gates exist.
    rules: list[dict[str, object]] = Field(max_length=0)


class Service(ServiceSpec):
    sources: list[SourceRef]


def load_catalogue(root: Path = ROOT / "knowledge") -> dict[str, Service]:
    rows = TypeAdapter(list[SourceRef]).validate_json((root / "sources.json").read_bytes())
    sources = {s.id: s for s in rows}
    if len(sources) != len(rows) or any(
        s.url.scheme != "https" or ((s.verification == "page_checked") != bool(s.retrieved_at))
        for s in rows
    ):
        raise ValueError("Invalid source registry")
    services: dict[str, Service] = {}
    for path in sorted((root / "services").glob("*.json")):
        spec = ServiceSpec.model_validate_json(path.read_bytes())
        if spec.id != path.stem or not all(
            k in sources and sources[k].retrieved_at for k in spec.source_ids
        ):
            raise ValueError(f"Check service id or source for {path.name}")
        services[spec.id] = Service(
            **spec.model_dump(), sources=[sources[k] for k in spec.source_ids]
        )
    order = ["tn-rev-103", "tnpsc", "dge-sslc"]
    if not set(order) <= services.keys():
        raise ValueError("Missing primary service")
    return {k: services[k] for k in order} | services
