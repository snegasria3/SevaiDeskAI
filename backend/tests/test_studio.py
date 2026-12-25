import json
from io import BytesIO
from zipfile import ZipFile

import httpx
import pytest
from PIL import Image
from pypdf import PdfReader, PdfWriter

from backend.app.main import create_app
from backend.app.settings import Settings
from backend.app.studio import combine_records, prepare_scan, sample_record, sample_scan


@pytest.fixture
def anyio_backend():
    return "asyncio"


def test_scan():
    data = sample_scan()
    processed = prepare_scan(data)
    assert processed.crop == (120, 120, 720, 920)
    result = Image.open(BytesIO(processed.data))
    result.load()
    assert result.size == (300, 400) and result.format == "JPEG"
    assert len(processed.data) <= 20000 < len(data)
    assert Image.open(BytesIO(data)).size == (840, 1040)
    with pytest.raises(ValueError, match="retake"):
        prepare_scan(sample_scan(True))
    with pytest.raises(ValueError, match="unsatisfiable"):
        prepare_scan(data, 50)


def test_protected_pdf_refused():
    writer = PdfWriter()
    writer.add_blank_page(width=220, height=200)
    writer.encrypt("sample")
    out = BytesIO()
    writer.write(out)
    with pytest.raises(ValueError, match="protected"):
        combine_records([out.getvalue()])


@pytest.mark.anyio
async def test_studio_workflow():
    origin = "http://127.0.0.1:5173"
    app = create_app(Settings(permitted_origin=origin))
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=origin, headers={"Origin": origin}
    ) as c:
        job = (
            await c.post("/api/jobs", json={"service_id": "tn-rev-103", "synthetic_consent": True})
        ).json()
        base = f"/api/jobs/{job['id']}/studio/"

        def url(path):
            return base + path + "?version=1"

        async def scan(data):
            return await c.post(
                url("inspect"), headers={"content-type": "image/jpeg"}, content=data
            )

        assert (await scan(b"unexpected")).status_code == 422
        assert (await scan(bytes(150001))).status_code == 413
        assert (await scan(sample_scan(True))).status_code == 400
        response = await scan((await c.get(url("sample/scan"))).content)
        assert response.json()["conflict"] and response.json()["stats"]["pages"] == 2
        review = {"source": "intake", "confirmed": True}
        assert (
            await c.post(url("review/pdf"), json={**review, "confirmed": False})
        ).status_code == 400
        assert (await c.post(base + "review/pdf?version=2", json=review)).status_code == 409
        archive = await c.post(url("review/zip"), json=review)
        with ZipFile(BytesIO(archive.content)) as z:
            assert set(z.namelist()) == {
                "worksheet.pdf",
                "evidence.pdf",
                "manifest.json",
                "sample-crop.jpg",
            }
            doc = PdfReader(BytesIO(z.read("worksheet.pdf")))
            assert "NOT SUBMITTED" in doc.pages[0].extract_text()
            assert round(doc.pages[0].mediabox.width) == 595
            fields = doc.get_fields() or {}
            assert fields["dob"]["/V"] == "14/06/2000"
            widgets = [
                a.get_object()
                for a in doc.pages[0].get("/Annots", [])
                if a.get_object()["/Subtype"] == "/Widget"
            ]
            assert len(widgets) == 3 and all(w["/AP"]["/N"].get_data() for w in widgets)
            manifest = json.loads(z.read("manifest.json"))
            assert not manifest["submitted"] and manifest["sources"][0]["retrieved_at"]
            merged = PdfReader(BytesIO(z.read("evidence.pdf")))
            assert len(merged.pages) == 2
            for i, kind in enumerate(("intake", "income")):
                assert (
                    merged.pages[i].extract_text()
                    == PdfReader(BytesIO(sample_record(kind))).pages[0].extract_text()
                )
            Image.open(BytesIO(z.read("sample-crop.jpg"))).verify()
        handoff = (await c.post(url("review/handoff"), json=review)).json()
        assert handoff["confirmed_fields"] == {"applicant_name": "SAMPLE KAVIN"}
        assert handoff["target_origin"] == "http://127.0.0.1:4174"
        c.cookies.clear()
        assert (await c.get(url("sample/scan"))).status_code == 404
        assert (await c.post(url("review/zip"), json=review)).status_code == 404
