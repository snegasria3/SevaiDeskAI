"""Read one synthetic note at a time. Never pass arbitrary public uploads to a parser."""

import asyncio
import json
import re
import ssl
from functools import partial
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sarvamai import SarvamAI
from sarvamai.core.request_options import RequestOptions

from .assistant_api import LocalCalls
from .studio import read_record, sample_record


class Extracted(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    name: str | None = Field(None, max_length=80)
    dob: str | None = Field(None, max_length=16)
    monthly: int | None = Field(None, ge=0, le=9999999)


SCHEMA = json.dumps(
    {
        "type": "object",
        "properties": {
            "name": {"type": "string", "description": "Name exactly as printed"},
            "dob": {"type": "string", "description": "Birth date as DD/MM/YYYY"},
            "monthly": {
                "type": "integer",
                "description": "Monthly income in INR if present, otherwise null",
            },
        },
    }
)


async def extract_note(sdk: SarvamAI, data: bytes, call, delay: float = 2):
    options: RequestOptions = {"max_retries": 0}
    started = await call(
        partial(
            sdk.doc_ai.extract,
            file=[("sample.pdf", data, "application/pdf")],
            schema=SCHEMA,
            language="en-IN",
            model="sarvam-vision-v1",
            output_format="json",
            request_options=options,
        )
    )
    job = started.job_id
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,160}", job):
        raise ValueError("Invalid provider job")
    for _ in range(8):
        await asyncio.sleep(delay)
        state = await call(partial(sdk.doc_ai.get_status, job_id=job, request_options=options))
        if state.job_id != job:
            raise ValueError("Unrelated result")
        if state.status in {"pending", "running"}:
            continue
        if state.status != "completed":
            raise ValueError("Incomplete result")
        out = await call(partial(sdk.doc_ai.get_results, job_id=job, request_options=options))
        if out.job_id != job or out.type != "extract" or out.status != "completed":
            raise ValueError("Result mismatch")
        return Extracted.model_validate(out.result)
    raise ValueError("Polling limit reached")


def evidence_routes(app: FastAPI, owned, budget: LocalCalls):
    @app.post("/api/jobs/{job_id}/read-note")
    async def read_note(
        request: Request,
        job_id: str,
        version: int,
        mode: Literal["local", "sarvam"] = "local",
        consent: bool = False,
    ):
        def check_owner():
            _, job = owned(request, job_id)
            if job.service_id != "tn-rev-103":
                raise HTTPException(404, "Unknown job")
            if version != job.version:
                raise HTTPException(409, "Stale version")

        check_owner()
        if request.headers.get("content-type") != "application/pdf":
            raise HTTPException(415, "Use an original training PDF")
        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > 65536:
                raise HTTPException(413, "Training PDF too large")
            data.extend(chunk)
        kind = next((k for k in ("intake", "income") if data == sample_record(k)), None)
        if not kind:
            raise HTTPException(422, "Only an unmodified sample is accepted")
        check_owner()
        raw = bytes(data)
        fields = await asyncio.to_thread(read_record, raw)
        extracted = Extracted(
            name=fields.get("Name"),
            dob=fields.get("Birth date"),
            monthly=int(fields["Monthly income INR"]) if "Monthly income INR" in fields else None,
        )
        if mode == "sarvam":
            if not consent or not budget.available(request) or budget.remaining < 10:
                raise HTTPException(403, "Consent and a local allowance of ten requests required")

            first = True

            async def call(fn):
                nonlocal first
                check_owner()
                initial, first = first, False
                return await budget.invoke(
                    request, fn, "document" if initial else "poll", 5 if initial else 1
                )

            try:
                with httpx.Client(
                    verify=ssl.create_default_context(), timeout=7, follow_redirects=False
                ) as client:
                    sdk = SarvamAI(
                        api_subscription_key=budget.settings.sarvam_api_key.get_secret_value(),
                        httpx_client=client,
                    )
                    extracted = await extract_note(sdk, raw, call)
            except ValueError as e:
                raise HTTPException(502, "Incomplete extraction. Use the local reader.") from e
        check_owner()
        return {
            "source": kind,
            "page": 1,
            "mode": mode,
            "values": extracted,
            "state": "unconfirmed",
            "version": version,
        }
