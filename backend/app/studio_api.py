"""Stateless transformations of public training fixtures, scoped to a current job."""

import asyncio
from functools import lru_cache
from secrets import token_urlsafe
from time import time
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StrictBool

from .catalogue import Service
from .studio import combine_records, prepare_scan, read_record, sample_record, sample_scan
from .studio_export import package, worksheet


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: Literal["intake", "income"]
    confirmed: StrictBool


@lru_cache(maxsize=1)
def analyze():
    a, b = sample_record("intake"), sample_record("income")
    left, right = read_record(a), read_record(b)
    photo = prepare_scan(sample_scan())
    combined = combine_records([a, b])
    stats = {
        "before": len(sample_scan()),
        "after": len(photo.data),
        "crop": photo.crop,
        "quality": photo.quality,
        "laplacian": photo.clarity,
        "original_pdf_bytes": len(a) + len(b),
        "merged_pdf_bytes": len(combined),
        "pages": 2,
        "demo_target": "300 x 400 px JPEG, at most 20000 bytes",
    }
    return {
        "intake": left,
        "income": right,
        "conflict": left["Birth date"] != right["Birth date"],
        "stats": stats,
    }


def install_studio(app: FastAPI, owned, catalogue: dict[str, Service]) -> None:
    base = "/api/jobs/{job_id}/studio"
    semaphore = asyncio.Semaphore(2)

    def guard(request: Request, job_id: str, version: int):
        _, job = owned(request, job_id)
        if job.service_id != "tn-rev-103":
            raise HTTPException(404, "Unavailable for this service")
        if job.version != version:
            raise HTTPException(409, "Stale job")
        return job

    @app.get(base + "/sample/{name}")
    async def sample(
        request: Request,
        job_id: str,
        version: int,
        name: Literal["intake", "income", "scan", "crop", "blur"],
    ):
        guard(request, job_id, version)
        if name in ("intake", "income"):
            return Response(
                sample_record(name),
                media_type="application/pdf",
                headers={"Content-Disposition": f'attachment; filename="sample-{name}.pdf"'},
            )
        if name == "crop":
            content = prepare_scan(sample_scan()).data
        else:
            content = sample_scan(name == "blur")
        return Response(content, media_type="image/jpeg")

    @app.post(base + "/inspect")
    async def inspect(request: Request, job_id: str, version: int):
        guard(request, job_id, version)
        # Only the built-in images can enter the decoder. Arbitrary public uploads stay disabled.
        if request.headers.get("content-type") != "image/jpeg":
            raise HTTPException(415, "JPEG samples only")
        raw = bytearray()
        async for block in request.stream():
            if len(raw) + len(block) > 150_000:
                raise HTTPException(413, "Sample too large")
            raw.extend(block)
        async with semaphore:
            if raw not in (sample_scan(), sample_scan(True)):
                raise HTTPException(422, "Choose the original sample file")
            try:
                await asyncio.to_thread(prepare_scan, bytes(raw))
            except ValueError as e:
                raise HTTPException(400, "Retake the image") from e
            result = await asyncio.to_thread(analyze)
        guard(request, job_id, version)
        return result

    @app.post(base + "/review/{kind}")
    async def review(
        request: Request,
        job_id: str,
        version: int,
        kind: Literal["pdf", "zip", "handoff"],
        choice: Review,
    ):
        job = guard(request, job_id, version)
        if not choice.confirmed:
            raise HTTPException(400, "Review the sample first")
        async with semaphore:
            result = await asyncio.to_thread(analyze)
            matched = result[choice.source]
            values = {
                "name": matched["Name"],
                "date": matched["Birth date"],
                "monthly": result["income"]["Monthly income INR"],
                "source": choice.source,
            }
            if kind == "handoff":
                guard(request, job_id, version)
                return {
                    "type": "SET_JOB",
                    "v": 1,
                    "job_id": job_id,
                    "job_version": version,
                    "service_id": job.service_id,
                    "expires_at": min(job.expires_at, int(time()) + 600) * 1000,
                    "nonce": token_urlsafe(24),
                    "target_origin": "http://127.0.0.1:4174",
                    "confirmed_fields": {"applicant_name": values["name"]},
                }
            photo = await asyncio.to_thread(prepare_scan, sample_scan())
            service = catalogue[job.service_id]
            if kind == "pdf":
                data = await asyncio.to_thread(worksheet, values, service, photo.data)
            else:
                data = await asyncio.to_thread(
                    package, values, service, photo.data, result["stats"]
                )
        guard(request, job_id, version)
        return Response(
            data,
            media_type=f"application/{kind}",
            headers={"Content-Disposition": f'attachment; filename="sample-draft.{kind}"'},
        )
