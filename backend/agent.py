"""The preparation agent. Sarvam 105B picks tools; this file validates and runs them.

Files stay in the operator's browser, so file tools return an instruction ("action")
that the browser carries out and measures. The model never sees file names or contents.
"""

import json
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .catalogue import Service, services
from .rules import PreparedFile, evaluate, missing_message, valid_answers
from .sarvam import Sarvam
from .search import find_services, normalize

MAX_MODEL_CALLS = 5  # The last one may only answer, so the operator always gets a reply.
MAX_TOOL_RUNS = 8


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FindService(Args):
    """Search the 50-service catalogue. Use this when the operator names or describes a service."""

    query: str = Field(max_length=120, description="Service words in Tamil or English")


class OpenService(Args):
    """Open one catalogue service so its checklist is shown. Only when a single service fits."""

    service_id: str = Field(max_length=60)


class SetAnswer(Args):
    """Record an answer the operator clearly stated for a checklist question of the open service."""

    question_id: str = Field(max_length=60)
    value: bool | str
    quote: str = Field(
        min_length=2,
        max_length=200,
        description="The operator's exact words about this question, copied from the last message",
    )


class CheckReadiness(Args):
    """List what is done, missing or needs fixing for the open service."""


class PrepareFile(Args):
    """Crop, resize or compress an uploaded file to fit one requirement of the open service."""

    file_id: str = Field(max_length=20, description="An id from the uploads list, such as f1")
    requirement_id: str = Field(max_length=60)


class OpenTool(Args):
    """Open a photo or PDF tool for work that is not tied to a service."""

    tool: Literal["photo", "sheet", "idcard", "scan", "merge", "split", "compress", "images"]
    target_kb: Annotated[int, Field(ge=1, le=5000)] | None = None


class ClearWorkspace(Args):
    """Offer to clear everything because the operator says this customer is finished."""


TOOLS: dict[str, type[Args]] = {
    "find_service": FindService,
    "open_service": OpenService,
    "set_answer": SetAnswer,
    "check_readiness": CheckReadiness,
    "prepare_file": PrepareFile,
    "open_tool": OpenTool,
    "clear_workspace": ClearWorkspace,
}


def tool_schemas() -> list[dict[str, Any]]:
    schemas = []
    for name, model in TOOLS.items():
        parameters = model.model_json_schema()
        description = parameters.pop("description")
        parameters.pop("title")
        function = {"name": name, "description": description, "parameters": parameters}
        schemas.append({"type": "function", "function": function})
    return schemas


class Upload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(pattern=r"^f\d{1,3}$")
    mime: str = Field(max_length=40)
    bytes: int = Field(ge=1)
    requirement_id: str | None = Field(None, max_length=60)


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=500)
    lang: Literal["ta", "en"] = "ta"
    service_id: str | None = Field(None, max_length=60)
    answers: dict[str, bool | str] = Field(default={}, max_length=20)
    uploads: list[Upload] = Field(default=[], max_length=30)
    files: list[PreparedFile] = Field(default=[], max_length=30)
    done: list[str] = Field(default=[], max_length=40)
    open_conflicts: int = Field(0, ge=0, le=100)
    previous_reply: str = Field("", max_length=900)


SYSTEM = """You help an operator at a Tamil Nadu e-Sevai counter prepare documents.
Use the tools to act. Do not only describe what could be done.
Rules:
- Requirements come only from tool results. Never invent documents, fees, eligibility or dates.
- When you need several tools at once, such as two answers, call them together.
- If several services fit, ask one short question instead of guessing.
- If a service has no verified checklist, say so and point to its official site.
- If the application window is closed, say so first.
- Never ask for Aadhaar, PAN, phone or account numbers.
- Record an answer only if the operator said it. Never assume one. Ask about the first
  unanswered question instead.
- "missing" means the operator has not added that file here yet.
- You prepare files only. You cannot submit, pay, log in, or change facts on a document.
- When names or dates differ between documents, ask the operator to check the originals.
Reply in {language}, in at most three short sentences, plain text without markdown."""


class Runner:
    def __init__(self, turn: Turn):
        self.turn = turn
        self.service: Service | None = services().get(turn.service_id or "")
        self.answers = valid_answers(self.service, turn.answers) if self.service else {}
        self.actions: list[dict[str, Any]] = []
        self.quotes: set[str] = set()
        self.log: list[dict[str, Any]] = []

    def describe(self) -> dict[str, Any]:
        s = self.service
        if not s:
            return {"open_service": None}
        state = {r["id"]: r for r in self.readiness()["requirements"]}
        return {
            "open_service": s.id,
            "name": s.label_en,
            "coverage": s.coverage,
            "window": s.window_status,
            "closes_at": s.closes_at,
            "official_url": s.official_url,
            "questions": [
                {
                    "id": q.id,
                    "text": q.label_en,
                    "values": [o.value for o in q.options] or [True, False],
                    "answer": self.answers.get(q.id),
                }
                for q in s.questions
            ],
            "requirements": [
                {"id": r.id, "name": r.label_en, "whose": r.subject_role, **state[r.id]}
                for r in s.requirements
            ],
        }

    def readiness(self) -> dict[str, Any]:
        assert self.service
        t = self.turn
        same = self.service.id == t.service_id
        return evaluate(
            self.service, self.answers, t.files if same else [], t.done if same else [],
            t.open_conflicts,
        )  # fmt: skip

    def run(self, name: str, raw: str) -> dict[str, Any]:
        model = TOOLS.get(name)
        if not model:
            return {"error": "unknown tool"}
        try:
            args = model.model_validate_json(raw or "{}")
        except ValidationError:
            return {"error": "invalid arguments"}
        result = getattr(self, name)(args)
        self.log.append({"tool": name, "ok": "error" not in result})
        return result

    def find_service(self, a: FindService) -> dict[str, Any]:
        found = find_services(a.query)
        return {
            "matches": [
                {"id": s.id, "name": s.label_en, "tamil": s.label_ta, "coverage": s.coverage}
                for s in found
            ]
        }

    def open_service(self, a: OpenService) -> dict[str, Any]:
        service = services().get(a.service_id)
        if not service:
            return {"error": "no such service, call find_service"}
        if self.turn.service_id not in (None, service.id) and self.turn.uploads:
            return {"error": "files are open for another service, ask the operator to clear first"}
        if service is not self.service:
            self.service, self.answers = service, {}
            self.actions.append({"type": "open_service", "service_id": service.id})
        return self.describe()

    def set_answer(self, a: SetAnswer) -> dict[str, Any]:
        if not self.service:
            return {"error": "no service is open"}
        if a.question_id in self.answers:
            return {"error": "already answered, only the operator can change it"}
        # The model may not fill gaps itself. Each answer needs its own words from the operator.
        quote = normalize(a.quote)
        if not quote or quote not in normalize(self.turn.text) or quote in self.quotes:
            return {"error": "the operator did not say this, ask them instead"}
        value = {"true": True, "false": False}.get(str(a.value).lower(), a.value)
        accepted = valid_answers(self.service, {a.question_id: value})
        if not accepted:
            return {"error": "unknown question or value"}
        self.quotes.add(quote)
        self.answers.update(accepted)
        self.actions.append({"type": "set_answer", "question_id": a.question_id, "value": value})
        return self.describe()

    def check_readiness(self, a: CheckReadiness) -> dict[str, Any]:
        return self.describe() if self.service else {"error": "no service is open"}

    def prepare_file(self, a: PrepareFile) -> dict[str, Any]:
        upload = next((u for u in self.turn.uploads if u.id == a.file_id), None)
        wanted = self.service.requirements if self.service else []
        requirement = next((r for r in wanted if r.id == a.requirement_id), None)
        if not upload or not requirement:
            return {"error": "unknown file or requirement"}
        if requirement.kind == "manual_action":
            return {"error": "this step has no file"}
        if upload.requirement_id not in (None, requirement.id):
            return {"error": "the operator assigned this file elsewhere"}
        self.actions.append(
            {"type": "prepare_file", "file_id": upload.id, "requirement_id": requirement.id}
        )
        return {"queued": True, "note": "The browser will prepare, measure and show the result."}

    def open_tool(self, a: OpenTool) -> dict[str, Any]:
        self.actions.append({"type": "open_tool", "tool": a.tool, "target_kb": a.target_kb})
        return {"opened": a.tool}

    def clear_workspace(self, a: ClearWorkspace) -> dict[str, Any]:
        self.actions.append({"type": "confirm_clear"})
        return {"asked": "The operator now sees a confirmation button."}


def run_turn(turn: Turn, sarvam: Sarvam) -> dict[str, Any]:
    runner = Runner(turn)
    context = {
        "state": runner.describe(),
        "uploads": [u.model_dump() for u in turn.uploads],
        "unresolved_conflicts": turn.open_conflicts,
    }
    language = "simple Tamil" if turn.lang == "ta" else "simple English"
    messages: list[Any] = [
        {"role": "system", "content": SYSTEM.format(language=language)},
        {"role": "user", "content": "Workspace: " + json.dumps(context, ensure_ascii=False)},
    ]
    if turn.previous_reply:
        messages.append({"role": "assistant", "content": turn.previous_reply})
    messages.append({"role": "user", "content": turn.text})
    reply = ""
    runs = 0
    for turn_number in range(1, MAX_MODEL_CALLS + 1):
        last = turn_number == MAX_MODEL_CALLS
        message = sarvam.chat(messages, tool_schemas(), "none" if last else "auto").message
        calls = [] if last else message.tool_calls or []
        if not calls:
            reply = (message.content or "").strip()[:900]
            break
        messages.append(
            {
                "role": "assistant",
                "content": message.content or "",
                "tool_calls": [
                    {
                        "id": c.id,
                        "type": "function",
                        "function": {"name": c.function.name, "arguments": c.function.arguments},
                    }
                    for c in calls
                ],
            }
        )
        for c in calls:
            runs += 1
            if runs > MAX_TOOL_RUNS:
                result: dict[str, Any] = {"error": "tool limit reached, answer now"}
            else:
                result = runner.run(c.function.name, c.function.arguments)
            content = json.dumps(result, ensure_ascii=False)
            messages.append({"role": "tool", "tool_call_id": c.id, "content": content})
    if not reply and runner.service:
        # The model sometimes ends without text. The rules can still say what is left.
        states = runner.readiness()["requirements"]
        reply = missing_message(runner.service, states, turn.lang)
    return {"reply": reply, "actions": runner.actions, "log": runner.log, "source": "sarvam"}
