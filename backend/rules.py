"""Deterministic checklist and readiness rules. The language model never decides these."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from .catalogue import AnswerNote, FileSpec, Requirement, Service

Answer = bool | str
Tri = bool | None


class PreparedFile(BaseModel):
    """Measured facts about the file chosen for one requirement. Never its name or content."""

    model_config = ConfigDict(extra="forbid")
    requirement_id: str = Field(max_length=60)
    mime: Literal["application/pdf", "image/jpeg", "image/png", "image/webp"]
    bytes: int = Field(ge=1, le=60_000_000)
    width: int | None = Field(None, ge=1, le=20000)
    height: int | None = Field(None, ge=1, le=20000)
    pages: int | None = Field(None, ge=1, le=200)
    quality_ok: bool = True


def holds(node: dict[str, Any] | None, answers: dict[str, Answer]) -> Tri:
    """Three-valued logic: an unanswered question gives None, never False."""
    if node is None:
        return True
    if "q" in node:
        if node["q"] not in answers:
            return None
        value = answers[node["q"]]
        return value == node["eq"] if "eq" in node else value in node["in"]
    if "all" in node:
        parts = [holds(n, answers) for n in node["all"]]
        return False if False in parts else None if None in parts else True
    parts = [holds(n, answers) for n in node["any"]]
    return True if True in parts else None if None in parts else False


def answer_notes(service: Service, answers: dict[str, Answer]) -> list[AnswerNote]:
    """What the official pages say about the answers given so far."""
    return [n for q in service.questions for n in q.notes if answers.get(q.id) == n.value]


def valid_answers(service: Service, answers: dict[str, Any]) -> dict[str, Answer]:
    """Keep only answers this service asks for, with an allowed value.

    A question that cannot apply is answered "no" here, whatever was sent. An adult was not born
    after 2023, so nobody is asked."""
    clean: dict[str, Answer] = {}
    for q in service.questions:
        asked = holds(q.ask_if, clean)
        if asked is False:
            clean[q.id] = False
        if not asked:
            continue
        value = answers.get(q.id)
        if (q.answer_type == "boolean" and isinstance(value, bool)) or (
            q.answer_type == "choice" and value in {o.value for o in q.options}
        ):
            clean[q.id] = value  # type: ignore[assignment]
    return clean


def spec_issues(spec: FileSpec | None, accepted: list[str], file: PreparedFile) -> list[str]:
    issues = []
    if accepted and file.mime not in accepted:
        issues.append("type")
    if spec:
        if spec.max_bytes and file.bytes > spec.max_bytes:
            issues.append("too_big")
        if spec.min_bytes and file.bytes < spec.min_bytes:
            issues.append("too_small")
        if (spec.width_px and file.width != spec.width_px) or (
            spec.height_px and file.height != spec.height_px
        ):
            issues.append("dimensions")
        if spec.max_pages and (file.pages or 1) > spec.max_pages:
            issues.append("pages")
    return issues


def requirement_state(
    r: Requirement, answers: dict[str, Answer], file: PreparedFile | None, done: set[str]
) -> dict[str, Any]:
    applies = holds(r.condition, answers)
    issues = spec_issues(r.file_spec, r.accepted_types, file) if file else []
    if file and not file.quality_ok:
        issues.append("quality")
    if applies is False:
        status = "not_needed"
    elif applies is None:
        status = "question"
    elif file:
        status = "fix" if issues else "done"
    elif r.id in done and r.kind in {"manual_action", "unknown"}:
        status = "done"
    elif r.stage == "later_verification":
        status = "later"
    elif r.kind == "optional":
        status = "optional"
    elif r.kind in {"manual_action", "unknown"}:
        status = "confirm"
    else:
        status = "missing"
    return {"id": r.id, "status": status, "issues": issues}


def evaluate(
    service: Service,
    answers: dict[str, Any],
    files: list[PreparedFile],
    done: list[str],
    open_conflicts: int = 0,
) -> dict[str, Any]:
    clean = valid_answers(service, answers)
    by_requirement = {f.requirement_id: f for f in files}
    states = [
        requirement_state(r, clean, by_requirement.get(r.id), set(done))
        for r in service.requirements
    ]
    blockers = [s for s in states if s["status"] in {"missing", "fix", "question", "confirm"}]
    if not service.requirements:
        state = "unsupported"
    elif not blockers and not open_conflicts:
        state = "ready_historical" if service.coverage == "historical_test" else "ready"
    elif files or done:
        state = "partial"
    else:
        state = "not_started"
    total = [s for s in states if s["status"] not in {"not_needed", "optional", "later"}]
    return {
        "service_id": service.id,
        "version": service.version,
        "answers": clean,
        "unanswered": [q.id for q in service.questions if q.id not in clean],
        "requirements": states,
        "state": state,
        "done": sum(s["status"] == "done" for s in total),
        "total": len(total),
        "open_conflicts": open_conflicts,
    }


def missing_message(service: Service, states: list[dict[str, Any]], lang: str) -> str:
    """What is still needed, in one sentence. Built from the rules, so it has no personal data."""
    wanted = {s["id"] for s in states if s["status"] in {"missing", "fix"}}
    own = "ta" if lang == "ta" else "en"
    names = [getattr(r, f"label_{own}") for r in service.requirements if r.id in wanted]
    label = getattr(service, f"label_{own}")
    if not service.requirements:
        return (
            f"{label}. இதன் ஆவணப் பட்டியல் சரிபார்க்கப்படவில்லை. அதிகாரப்பூர்வ தளத்தைப் பார்க்கவும்."
            if lang == "ta"
            else f"{label}. We have no verified list for this. Please check the official site."
        )
    if not names:
        return (
            f"{label}. தேவையான ஆவணங்கள் அனைத்தும் வந்துவிட்டன."
            if lang == "ta"
            else f"{label}. Every document on the list is here."
        )
    head = "இன்னும் தேவையான ஆவணங்கள்" if lang == "ta" else "Documents still needed"
    return f"{label}. {head}: " + ". ".join(names[:10]) + "."
