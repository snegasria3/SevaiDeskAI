import json
from io import BytesIO

import pytest
from fastapi import HTTPException
from reportlab.pdfgen.canvas import Canvas

from backend.app.assistant_api import local_candidates
from backend.app.catalogue import load_catalogue
from backend.app.prepare import inspect
from backend.app.settings import Settings
from backend.app.spending import Ledger
from backend.app.workspace import Draft, issues, load_forms, reports

SERVICES = {
    "tn-rev-103": "income certificate",
    "tnpsc": "Group IV",
    "tn-rev-201": "முதியோர் pension",
    "tn-rev-501": "பட்டா மாற்றம்",
    "tn-emp-503": "வேலைவாய்ப்பு பதிவு",
    "dge-sslc": "SSLC duplicate",
}


@pytest.mark.parametrize("service", SERVICES)
def test_field_requirements_and_export(service):
    catalogue = load_catalogue()
    assert local_candidates(SERVICES[service], catalogue) == [service]
    form = load_forms()[service]
    assert form["source"]["url"].startswith("https://")
    for section in form["sections"]:
        for field in section["fields"]:
            if not field["required"]:
                continue
            key = field["key"]
            condition = field.get("when")
            values = {condition["field"]: condition["equals"]} if condition else {}
            draft = Draft(values, {section["key"]: [{}]} if section["repeat"] else {})
            where = section["key"] + "." + key + (".1" if section["repeat"] else "")
            assert any(p["where"] == where and p["blocking"] for p in issues(form, draft)), where
            if condition:
                draft.values.clear()
                assert all(p["where"] != where for p in issues(form, draft)), where
    for spec in form["documents"]:
        cond = spec.get("when")
        draft = Draft({cond["field"]: cond["equals"]} if cond else {})
        if cond and cond["field"] == "has_agri":
            draft.rows["family"] = [{"agri": "1"}]
        if spec["mandatory"]:
            assert any(p["where"] == "doc." + spec["key"] for p in issues(form, draft))
    files = {}
    sample = Draft({"name": "Sample Kavin"})
    reports(files, form, sample, issues(form, sample))
    assert json.loads(files["application.json"])["fields"]["name"] == "Sample Kavin"
    assert json.loads(files["readiness.json"])["issues"]


def test_ledger_survives_restart_and_keeps_final_separate(tmp_path):
    settings = Settings(sarvam_usage_file=tmp_path / "meter.sqlite", sarvam_credit_limit=200)
    Ledger(settings).reserve("document", 199)
    with pytest.raises(HTTPException):
        Ledger(settings).reserve("document", 2)
    assert Ledger(settings).status()["reserved"] == 199
    settings.sarvam_phase = "verification"
    assert Ledger(settings).status()["limit"] == 100
    assert Ledger(settings).status()["reserved"] == 0


def test_document_hint_abstains_when_ambiguous():
    def pdf(text):
        buf = BytesIO()
        page = Canvas(buf)
        page.drawString(20, 600, text)
        page.save()
        return inspect(buf.getvalue())

    assert pdf("Sample salary certificate")["suggested_type"] == "salary"
    assert "suggested_type" not in pdf("Income certificate and salary certificate")


def test_boundaries():
    forms = load_forms()
    assert any(
        i["where"] == "land.whole" for i in issues(forms["tn-rev-501"], Draft({"whole": "No"}))
    )
    assert any(
        i["where"] == "person.dob"
        for i in issues(forms["tn-rev-201"], Draft({"dob": "2000-01-01"}))
    )
    files = {}
    reports(files, forms["tn-rev-201"], Draft({"bpl": "No", "bpl_id": "hidden"}), [])
    assert b"hidden" not in files["application.json"]
