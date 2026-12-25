from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest
from sarvamai import SarvamAI

from backend.app.evidence_api import extract_note
from backend.app.main import create_app
from backend.app.settings import Settings
from backend.app.studio import sample_record


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_review_one_sample():
    origin = "http://127.0.0.1:8172"
    app = create_app(Settings(permitted_origin=origin, sarvam_process_call_limit=0))
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=origin, headers={"origin": origin}
    ) as c:
        job = (
            await c.post("/api/jobs", json={"service_id": "tn-rev-103", "synthetic_consent": True})
        ).json()
        path = "/api/jobs/" + job["id"] + "/read-note?version=1"

        async def post(data, extra=""):
            return await c.post(
                path + extra, headers={"Content-Type": "application/pdf"}, content=data
            )

        sample = sample_record("income")
        assert (await post(bytes(65537))).status_code == 413
        assert (await post(sample + b"trailing")).status_code == 422
        assert (await post(sample, "&mode=sarvam")).status_code == 403
        assert (await post(sample, "&mode=sarvam&consent=true")).status_code == 403
        result = (await post(sample)).json()
        assert result["values"] == {"name": "SAMPLE KAVIN", "dob": "16/06/2000", "monthly": 12500}
        assert result["state"] == "unconfirmed" and result["source"] == "income"
        c.cookies.clear()
        assert (await post(sample)).status_code == 404


@pytest.mark.anyio
@pytest.mark.parametrize("status", ["completed", "pending", "failed", "partially_completed"])
async def test_bounded_document_poll(status):
    sdk = Mock(spec=SarvamAI)
    sdk.doc_ai.extract.return_value = SimpleNamespace(job_id="sample_id")
    sdk.doc_ai.get_status.return_value = SimpleNamespace(job_id="sample_id", status=status)
    sdk.doc_ai.get_results.return_value = SimpleNamespace(
        job_id="sample_id",
        status=status,
        type="extract",
        result={"name": "SAMPLE", "monthly": None},
    )

    async def call(operation):
        return operation()

    if status == "completed":
        result = await extract_note(sdk, sample_record("intake"), call, 0)
        assert result.name == "SAMPLE" and result.monthly is None
    else:
        with pytest.raises(ValueError):
            await extract_note(sdk, sample_record("intake"), call, 0)
        assert not sdk.doc_ai.get_results.called
    assert sdk.doc_ai.get_status.call_count == (8 if status == "pending" else 1)
    assert sdk.doc_ai.extract.call_count == 1
