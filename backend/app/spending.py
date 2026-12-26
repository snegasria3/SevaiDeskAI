"""Reserve conservative credits before I/O. No identities, text, keys or document IDs."""

import sqlite3
from contextlib import closing

from fastapi import HTTPException

from .settings import Settings


class Ledger:
    def __init__(self, settings: Settings):
        self.path = settings.sarvam_usage_file
        self.phase = settings.sarvam_phase
        self.limit = min(settings.sarvam_credit_limit, 200 if self.phase == "development" else 100)

    def connect(self):
        self.path.parent.mkdir(exist_ok=True, parents=True)
        db = sqlite3.connect(self.path, timeout=3)
        db.execute(
            "CREATE TABLE IF NOT EXISTS usage(phase TEXT,operation TEXT,units INTEGER,at TEXT DEFAULT CURRENT_TIMESTAMP)"
        )
        return db

    def reserve(self, operation: str, units: int = 1):
        if units < 1 or operation not in {"tts", "stt", "chat", "document", "poll"}:
            raise ValueError("Invalid reservation")
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            total = db.execute(
                "SELECT coalesce(sum(units),0) FROM usage WHERE phase=?", (self.phase,)
            ).fetchone()[0]
            if total + units > self.limit:
                raise HTTPException(429, "Sarvam allowance reached. Continue manually.")
            db.execute(
                "INSERT INTO usage(phase,operation,units) VALUES(?,?,?)",
                (self.phase, operation, units),
            )

    def status(self):
        with closing(self.connect()) as db:
            rows = db.execute(
                "SELECT operation,count(*),sum(units) FROM usage WHERE phase=? GROUP BY operation",
                (self.phase,),
            ).fetchall()
        return {
            "phase": self.phase,
            "limit": self.limit,
            "reserved": sum(r[2] for r in rows),
            "attempts": {r[0]: r[1] for r in rows},
        }
