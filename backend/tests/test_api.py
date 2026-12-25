import json
from shutil import copytree

import httpx
import pytest
from pydantic import SecretStr, ValidationError

from backend.app.catalogue import load_catalogue
from backend.app.main import create_app
from backend.app.settings import ROOT, Settings

ORIGIN = "http://127.0.0.1:5173"
DATA = {"synthetic_consent": True, "service_id": "tn-rev-103"}


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def clock():
    return [1000]


@pytest.fixture
async def client(clock):
    app = create_app(
        Settings(
            permitted_origin=ORIGIN,
            session_ttl_minutes=1,
            sarvam_api_key=SecretStr("private-canary"),
        ),
        lambda: clock[0],
    )
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=ORIGIN, headers={"Origin": ORIGIN}
    ) as browser:
        yield browser


@pytest.mark.anyio
async def test_catalogue_and_health(client):
    health = await client.get("/api/health")
    assert health.json() == {
        "mode": "synthetic",
        "status": "ok",
        "live_ai": False,
        "uploads": False,
    }
    assert "private-canary" not in health.text
    items = (await client.get("/api/services")).json()
    assert len(items) >= 6 and all(
        s["portal_mode"] == "link_only" and not s["rules"] for s in items
    )
    assert items[0]["name"]["ta"] == "வருமானச் சான்றிதழ்"
    assert (await client.get("/api/services/tn-rev-103")).json() == items[0]
    assert (await client.get("/api/not-real")).json() == {"detail": "Unknown API route"}


@pytest.mark.anyio
@pytest.mark.parametrize("origin", ["", "https://untrusted.example", "http://127.0.0.1:51730"])
async def test_reject_other_origins(client, origin):
    assert (
        await client.post("/api/jobs", json=DATA, headers={"origin": origin})
    ).status_code == 403
    assert not (await client.get("/api/jobs")).json()


@pytest.mark.anyio
@pytest.mark.parametrize(
    "change,status",
    [
        ({"synthetic_consent": False}, 400),
        ({"service_id": "other"}, 404),
        ({"personal_name": "sample"}, 422),
        ({"synthetic_consent": "true"}, 422),
    ],
)
async def test_strict_intake(client, change, status):
    assert (await client.post("/api/jobs", json=DATA | change)).status_code == status
    assert not client.cookies


@pytest.mark.anyio
async def test_ownership_version_and_delete(client):
    created = await client.post("/api/jobs", json=DATA)
    assert (
        "HttpOnly" in created.headers["set-cookie"]
        and "SameSite=lax" in created.headers["set-cookie"]
    )
    url = "/api/jobs/" + created.json()["id"]
    second = (await client.post("/api/jobs", json=DATA | {"service_id": "tnpsc"})).json()
    first_session = client.cookies["sevai_session"]
    client.cookies.clear()
    await client.post("/api/jobs", json=DATA)
    assert (await client.get(url)).status_code == 404
    assert (await client.delete(url + "?version=1")).status_code == 404
    client.cookies.clear()
    client.cookies.set("sevai_session", first_session)
    assert (await client.get(url)).json() == created.json()
    assert (await client.delete(url + "?version=2")).status_code == 409
    assert (await client.delete(url + "?version=1")).json() == {"version": 2}
    assert (await client.get(url)).status_code == 404
    assert (await client.get("/api/jobs")).json() == [second]


@pytest.mark.anyio
async def test_capacity_and_expiry(client, clock):
    for _ in range(10):
        assert (await client.post("/api/jobs", json=DATA)).status_code == 201
    assert (await client.post("/api/jobs", json=DATA)).status_code == 429
    jobs = await client.get("/api/jobs")
    assert jobs.headers["cache-control"] == "no-store"
    clock[0] += 60
    assert (await client.get("/api/jobs/" + jobs.json()[0]["id"])).status_code == 404
    assert (await client.get("/api/jobs")).json() == []


def test_configuration():
    with pytest.raises(ValidationError):
        Settings(permitted_origin="http://external.example")
    assert Settings.model_validate({"demo_mode": "true"}).demo_mode


@pytest.mark.parametrize("change", [{"source_ids": ["missing"]}, {"rules": [{"required": True}]}])
def test_reject_unverified_rules(tmp_path, change):
    root = copytree(ROOT / "knowledge", tmp_path / "knowledge")
    p = root / "services" / "tn-rev-103.json"
    p.write_text(json.dumps(json.loads(p.read_bytes()) | change), encoding="utf8")
    with pytest.raises(ValueError):
        load_catalogue(root)
