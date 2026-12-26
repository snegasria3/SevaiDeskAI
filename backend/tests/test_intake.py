import base64
import json
import wave
from io import BytesIO

import httpx
import pytest
from pydantic import SecretStr

from backend.app.assistant_api import local_candidates, verify_clip
from backend.app.catalogue import load_catalogue
from backend.app.main import create_app
from backend.app.settings import Settings

ORIGIN = "http://127.0.0.1:5173"


@pytest.fixture
def anyio_backend():
    return "asyncio"


def browser(cap=0, **extra):
    cfg = Settings(
        sarvam_api_key=SecretStr("test-only"),
        **extra,
        permitted_origin=ORIGIN,
        sarvam_max_calls_per_turn=1,
        sarvam_process_call_limit=cap,
    )
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(cfg)),
        base_url=ORIGIN,
        headers={"origin": ORIGIN},
    )


@pytest.mark.parametrize(
    "text,expected",
    [
        ("எனக்கு வருமானச் சான்றிதழ் வேண்டும்", ["tn-rev-103"]),
        ("rev-101", ["tn-rev-101"]),
        ("income OR nativity", ["tn-rev-103", "tn-rev-102"]),
        ("income tax", []),
        ("unknown", []),
    ],
)
def test_matching(text, expected):
    assert local_candidates(text, load_catalogue()) == expected


def sound(frames=2000):
    out = BytesIO()
    with wave.open(out, "wb") as audio:
        audio.setparams((1, 2, 16000, 0, "NONE", ""))
        audio.writeframes(bytes(frames * 2))
    return out.getvalue()


def test_clip_bounds():
    verify_clip(sound(400000))
    for size in [100, 400001]:
        with pytest.raises(ValueError):
            verify_clip(sound(size))


@pytest.mark.anyio
async def test_local_fallback():
    async with browser() as c:
        result = await c.post("/api/assistant/route", json={"text": "income"})
        assert result.json() == {"source": "local", "candidates": ["tn-rev-103"]}
        assert (
            await c.post(
                "/api/assistant/route", json={"text": "income", "use_ai": True, "consent": True}
            )
        ).status_code == 403
        assert (await c.post("/api/assistant/speak?consent=true")).status_code == 403


@pytest.mark.anyio
async def test_provider_adapter_and_budget(monkeypatch, tmp_path):
    paths = []

    def respond(req):
        path = req.url.path
        paths.append(path)
        assert (
            req.url.host == "api.sarvam.ai" and req.headers["api-subscription-key"] == "test-only"
        )
        if path == "/speech-to-text":
            assert b"ta-IN" in req.content and b"saaras:v4" in req.content
            return httpx.Response(200, json={"transcript": "வருமானம்"})
        if path == "/text-to-speech":
            assert json.loads(req.content)["language_code"] == "ta-IN"
            return httpx.Response(200, json={"audios": [base64.b64encode(sound()).decode()]})
        assert path == "/v2/chat/completions"
        tool = {
            "type": "function",
            "id": "a",
            "function": {
                "name": "load_service",
                "arguments": json.dumps({"service": "tn-rev-103"}),
            },
        }
        return httpx.Response(
            200,
            json={
                "model": "sarvam-105b",
                "created": 123,
                "id": "x",
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "tool_calls",
                        "message": {"role": "assistant", "tool_calls": [tool]},
                    }
                ],
            },
        )

    original = httpx.Client
    monkeypatch.setattr(
        httpx, "Client", lambda **kw: original(transport=httpx.MockTransport(respond), **kw)
    )
    async with browser(3, sarvam_usage_file=tmp_path / "usage.sqlite") as c:
        for text, consent in [("test", False), ("test 1234", True)]:
            assert (
                await c.post(
                    "/api/assistant/route", json={"text": text, "use_ai": True, "consent": consent}
                )
            ).status_code == 400
        headers = {"Content-Type": "audio/wav"}
        assert (
            await c.post("/api/assistant/transcribe?consent=true", content=b"bad", headers=headers)
        ).status_code == 422
        assert not paths
        a = await c.post("/api/assistant/transcribe?consent=true", content=sound(), headers=headers)
        assert a.json() == {"transcript": "வருமானம்"}
        b = await c.post(
            "/api/assistant/route",
            json={"text": a.json()["transcript"], "consent": True, "use_ai": True},
        )
        assert b.json() == {"source": "sarvam", "candidates": ["tn-rev-103"]}
        assert (await c.post("/api/assistant/speak?consent=true")).content == sound()
        assert (await c.post("/api/assistant/speak?consent=true")).status_code == 403
        assert len(paths) == 3


@pytest.mark.anyio
async def test_checklist_isolation():
    async with browser() as c:

        async def create():
            j = await c.post(
                "/api/jobs", json={"service_id": "tn-rev-103", "synthetic_consent": True}
            )
            return "/api/jobs/" + j.json()["id"]

        first, second = await create(), await create()
        change = {"version": 1, "item": "photo", "state": "available"}
        path = first + "/checklist"
        assert (await c.patch(path, json=change | {"item": "invented"})).status_code == 422
        res = (await c.patch(path, json=change)).json()
        assert res["version"] == 2 and res["items"][0]["state"] == "available"
        assert len(res["items"]) == 9 and res["sources"][0]["id"] == "list"
        assert (await c.patch(path, json=change)).status_code == 409
        assert all(
            i["state"] == "unknown" for i in (await c.get(second + "/checklist")).json()["items"]
        )
        assert (await c.delete(first + "?version=2")).status_code == 200
        assert (await c.get(path)).status_code == 404
        c.cookies.clear()
        assert (await c.get(second + "/checklist")).status_code == 404
