"""Spend guard. Reserves an estimate before each paid call and stops at the budget.

Prices are the public pay-as-you-go rates from docs.sarvam.ai, read on 27 December 2026.
Only the operation, time and estimate are written. Request text is never recorded.
"""

import json
import threading
from datetime import UTC, datetime

from .config import Settings


class BudgetReached(Exception):
    pass


# Rupees per million tokens, input then output.
MODEL_PRICES = {
    "sarvam-105b": (10, 25),
    "sarvam-105b-conversations": (10, 25),
    "glm5.3-flash": (13.5, 45),
    "gemma4": (35, 90),
    "deepseekv4.1-flash-1214": (14, 55),
    "sarvam-prism": (4, 0),
}


def chat_cost(input_tokens: int, output_tokens: int, model: str = "sarvam-105b") -> float:
    paid_in, paid_out = MODEL_PRICES[model]
    return (input_tokens * paid_in + output_tokens * paid_out) / 1e6


def translate_cost(characters: int) -> float:
    """Translating and transliterating cost the same."""
    return characters * 2 / 1000


def speech_cost(seconds: float) -> float:
    return seconds * 0.49 / 60


def dictate_cost(seconds: float) -> float:
    return seconds * 0.5 / 60


def voice_cost(characters: int) -> float:
    return characters * 2 / 1000


def document_cost(pages: int) -> float:
    return pages * 1.0


class Ledger:
    def __init__(self, settings: Settings):
        self.path = settings.ledger_path
        self.budget = settings.ai_budget_inr
        self.lock = threading.Lock()

    def spent(self) -> float:
        try:
            lines = self.path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return 0.0
        return round(sum(json.loads(line)["inr"] for line in lines if line), 5)

    def reserve(self, operation: str, inr: float) -> None:
        with self.lock:
            if self.spent() + inr > self.budget:
                raise BudgetReached
            self.path.parent.mkdir(parents=True, exist_ok=True)
            row = {"at": datetime.now(UTC).isoformat(timespec="seconds"), "op": operation}
            with self.path.open("a", encoding="utf-8") as f:
                f.write(json.dumps({**row, "inr": round(inr, 5)}) + "\n")


class OwnKeyLedger(Ledger):
    """An operator's own key is their own money, so the shared limit does not apply to it."""

    def spent(self) -> float:
        return 0.0

    def reserve(self, operation: str, inr: float) -> None:
        return None
