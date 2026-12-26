from io import BytesIO
from zipfile import ZipFile

import httpx
import numpy as np
import pytest
from PIL import Image

from backend.app.main import create_app
from backend.app.prepare import prepare
from backend.app.settings import Settings
from backend.app.workspace import load_forms

ORIGIN = "http://127.0.0.1:5173"


@pytest.fixture
def anyio_backend():
    return "asyncio"


def client(**settings):
    app = create_app(Settings(permitted_origin=ORIGIN, **settings))
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=ORIGIN, headers={"Origin": ORIGIN}
    )


def picture(width=900, height=1200) -> bytes:
    noise = np.random.default_rng(1).integers(0, 256, (height, width, 3), dtype=np.uint8)
    out = BytesIO()
    Image.fromarray(noise).save(out, "PNG")
    return out.getvalue()


async def start(http, service):
    body = {"service_id": service, "synthetic_consent": True}
    return (await http.post("/api/jobs", json=body)).json()["id"]


def test_every_service_has_sourced_form():
    forms = load_forms()
    assert len(forms) == 10
    assert all(f["sections"] and f["documents"] and f["source"]["pages"] for f in forms.values())


def test_photo_meets_limit_without_touching_original():
    original = picture()
    data, extension, _ = prepare(original, {"kind": "photo", "max_kb": 50})
    assert extension == "jpg" and len(data) <= 50 * 1024
    spec = {"kind": "photo", "max_kb": 50, "width": 130, "height": 170, "strip": 55}
    exact, _, _ = prepare(original, spec, "Sample Kavin", "01-12-2026")
    assert Image.open(BytesIO(exact)).size == (130, 170)
    with pytest.raises(ValueError):
        prepare(picture(60, 60), spec, "Sample", "01-12-2026")


@pytest.mark.anyio
async def test_draft_upload_and_package():
    async with client(local_uploads=True) as http:
        job = await start(http, "tn-rev-103")
        base = f"/api/jobs/{job}"
        empty = (await http.get(base + "/draft")).json()
        assert not empty["ready"] and empty["uploads_allowed"]
        body = {
            "version": empty["version"],
            "values": {"name": "Sample <b>", "name_ta": "மாதிரி", "mobile": "123"},
            "rows": {"family": [{"agri": "1000", "salary": "500"}]},
        }
        saved = (await http.put(base + "/draft", json=body)).json()
        assert saved["annual_income"] == 18000
        assert "doc.land" in [i["where"] for i in saved["issues"]]
        assert (await http.put(base + "/draft", json=body)).status_code == 409
        url = f"{base}/documents?version={saved['version']}&requirement=photo&consent=true"
        added = (await http.post(url, content=picture())).json()
        document = added["documents"][0]
        assert document["prepared_bytes"] <= 50 * 1024
        packed = await http.post(
            base + "/package", json={"version": added["version"], "confirmed": True}
        )
        with ZipFile(BytesIO(packed.content)) as archive:
            assert set(archive.namelist()) == {
                "worksheet.html",
                "photo-1.jpg",
                "manifest.json",
                "application.json",
                "readiness.json",
            }
            page = archive.read("worksheet.html").decode()
            assert "மாதிரி" in page and "Sample &lt;b&gt;" in page and "INCOMPLETE" in page


@pytest.mark.anyio
async def test_uploads_off_by_default_and_jobs_stay_private():
    async with client() as http:
        job = await start(http, "dge-sslc")
        url = f"/api/jobs/{job}/documents?version=1&requirement=police&consent=true"
        assert (await http.post(url, content=picture(50, 50))).status_code == 403
        http.cookies.clear()
        assert (await http.get(f"/api/jobs/{job}/draft")).status_code == 404
