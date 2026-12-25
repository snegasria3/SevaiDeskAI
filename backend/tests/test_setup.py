import json
import sys

import httpx
import pytest
from pydantic import ValidationError

from backend.app.settings import ROOT, Settings
from scripts import smoke_sarvam


def test_example_file_is_valid(monkeypatch):
    monkeypatch.delenv("DEMO_MODE", raising=False)
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    monkeypatch.delenv("SARVAM_SMOKE_MAX_REQUESTS", raising=False)

    class Example(Settings):
        model_config = Settings.model_config | {"env_file": ROOT / ".env.example"}

    config = Example()
    assert config.demo_mode and not config.sarvam_api_key.get_secret_value()
    assert config.sarvam_smoke_max_requests == 0
    with pytest.raises(ValidationError):
        Settings(demo_mode=False)


def test_no_credentials(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["smoke", "--chat", "--live"])
    monkeypatch.setenv("SARVAM_API_KEY", "")
    monkeypatch.setenv("SARVAM_SMOKE_MAX_REQUESTS", "4")
    assert smoke_sarvam.main() == 2
    assert "SARVAM_API_KEY locally" in capsys.readouterr().out


def test_wrong_key_is_redacted(tmp_path, monkeypatch, capsys):
    def respond(request):
        if request.url.path == "/v2/models":
            return httpx.Response(200, json={"data": [{"id": "sarvam-105b"}]})
        return httpx.Response(403, json={"error": {"message": "failed secret-canary"}})

    client = httpx.Client(transport=httpx.MockTransport(respond))
    monkeypatch.setattr(smoke_sarvam, "ROOT", tmp_path)
    monkeypatch.setattr(httpx, "Client", lambda **kwargs: client)
    monkeypatch.setattr(sys, "argv", ["smoke", "--chat", "--live"])
    monkeypatch.setenv("SARVAM_API_KEY", "secret-canary")
    monkeypatch.setenv("SARVAM_SMOKE_MAX_REQUESTS", "4")
    monkeypatch.setenv("SARVAM_CHAT_MODEL", "sarvam-105b")
    assert smoke_sarvam.main() == 1
    evidence = (tmp_path / "artifacts/sarvam-chat.json").read_text()
    assert json.loads(evidence)["status"] == "HTTP 403"
    assert "secret-canary" not in capsys.readouterr().out + evidence
