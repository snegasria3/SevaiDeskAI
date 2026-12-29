"""Accounts with an invented Supabase. No test here can reach the network."""

import base64
import json
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.accounts import TRIES, Accounts
from backend.config import Settings
from backend.main import create_app
from backend.official import Official

BASE = "http://localhost"
GOOD = {"email": "operator@example.com", "password": "practice words 42"}


class FakeSupabase:
    def __init__(self):
        self.live = {"access-1"}
        self.refresh = {"refresh-1"}
        self.down = False
        self.sent: list[httpx.Request] = []
        self.confirm = False

    def session(self, n):
        self.live.add(f"access-{n}")
        self.refresh.add(f"refresh-{n}")
        return httpx.Response(
            200,
            json={
                "access_token": f"access-{n}",
                "refresh_token": f"refresh-{n}",
                "expires_in": 3600,
            },
        )

    def __call__(self, request):
        self.sent.append(request)
        if self.down:
            return httpx.Response(503, text="down")
        path, token = request.url.path, request.headers.get("authorization", "")[7:]
        body = json.loads(request.content) if request.content else {}
        if path == "/auth/v1/settings":
            return httpx.Response(200, json={"external": {"google": True}})
        if path == "/auth/v1/signup":
            return httpx.Response(200, json={"id": "u"}) if self.confirm else self.session(1)
        if path == "/auth/v1/token":
            kind = request.url.params["grant_type"]
            if kind == "password" and body != GOOD:
                return httpx.Response(400, json={"error_code": "invalid_credentials"})
            if kind == "refresh_token":
                if body["refresh_token"] not in self.refresh:
                    return httpx.Response(400, json={"error_code": "refresh_token_not_found"})
                self.refresh.discard(body["refresh_token"])
                return self.session(2)
            return self.session(1)
        if token not in self.live:
            return httpx.Response(403, json={"error_code": "session_not_found"})
        if path == "/auth/v1/logout":
            self.live.discard(token)
        if path.endswith("/open_account"):
            row = {"id": "u", "name": "Practice", "centre": "", "vault_key": "a2V5"}
            return httpx.Response(200, json=row)
        return httpx.Response(200, json={})


@pytest.fixture
def cloud(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    config = Settings(
        _env_file=None,  # type: ignore[call-arg]
        usage_file=tmp_path / "usage.jsonl",
        supabase_url="https://practice.supabase.co",
        supabase_publishable_key="public",
    )
    fake = FakeSupabase()
    accounts = Accounts(config, httpx.MockTransport(fake))
    app = create_app(config, None, Official(False), accounts)
    headers = {"Origin": BASE, "X-SevaiDesk": "1"}
    return TestClient(app, base_url=BASE, headers=headers, follow_redirects=False), fake


def code(response):
    return response.json()["detail"]["code"]


def test_nothing_works_without_signing_in(cloud):
    client, fake = cloud
    for path in ("agent", "evaluate", "search", "look", "say", "transcribe", "extract", "key"):
        r = client.post(f"/api/{path}", json={})
        assert (r.status_code, code(r)) == (401, "signed_out"), path
    assert not fake.sent  # No cookie, so Supabase is not even asked.
    client.cookies.set("sd_access", "forged")
    assert client.post("/api/search", json={"text": "income"}).status_code == 401


def test_sign_in_gives_only_locked_down_cookies(cloud):
    client, _ = cloud
    r = client.post("/api/auth/signin", json=GOOD)
    assert r.json() == {"signed_in": True}
    cookies = r.headers.get_list("set-cookie")
    assert len(cookies) == 2
    assert all("HttpOnly" in c and "SameSite=strict" in c for c in cookies)
    assert "access-1" not in r.text
    assert client.post("/api/search", json={"text": "income"}).status_code == 200
    assert client.post("/api/auth/session").json()["name"] == "Practice"


def test_the_phone_number_and_state_come_back_from_sign_up(cloud):
    client, fake = cloud
    new = {**GOOD, "name": "Practice", "phone": "9000000001", "state": "KA"}
    assert client.post("/api/auth/signup", json=new).json() == {"signed_in": True}
    told = json.loads(fake.sent[-1].content)["data"]
    assert (told["phone"], told["state"]) == ("9000000001", "KA")
    # Supabase puts what was given at sign-up into the token.
    own = json.dumps({"user_metadata": told}).encode()
    token = "h." + base64.urlsafe_b64encode(own).rstrip(b"=").decode() + ".s"
    fake.live.add(token)
    client.cookies.set("sd_access", token)
    me = client.post("/api/auth/session").json()
    assert (me["name"], me["phone"], me["state"]) == ("Practice", "9000000001", "KA")
    for wrong in ({"phone": "12345"}, {"state": "Kerala"}):
        assert client.post("/api/auth/signup", json={**new, **wrong}).status_code == 422


def test_a_token_without_those_details_is_fine(cloud):
    client, _ = cloud
    client.post("/api/auth/signin", json=GOOD)
    me = client.post("/api/auth/session").json()
    assert (me["phone"], me["state"]) == ("", "")


def test_cookies_are_secure_on_the_host(cloud, monkeypatch, tmp_path):
    monkeypatch.setenv("VERCEL", "1")
    client, fake = cloud
    config = Settings(_env_file=None, supabase_url="https://p.supabase.co",  # type: ignore[call-arg]
                      supabase_publishable_key="public")  # fmt: skip
    app = create_app(config, None, Official(False), Accounts(config, httpx.MockTransport(fake)))
    hosted = TestClient(app, base_url=BASE, headers=dict(client.headers))
    r = hosted.post("/api/auth/signin", json=GOOD)
    assert all("Secure" in c for c in r.headers.get_list("set-cookie"))


def test_signing_out_ends_the_session_for_a_copied_cookie_too(cloud):
    client, _ = cloud
    client.post("/api/auth/signin", json=GOOD)
    assert client.post("/api/search", json={"text": "income"}).status_code == 200
    client.post("/api/auth/signout")
    client.cookies.set("sd_access", "access-1")
    assert client.post("/api/search", json={"text": "income"}).status_code == 401


def test_guessing_a_password_is_slowed_down(cloud):
    client, fake = cloud
    wrong = {**GOOD, "password": "wrong"}
    for _ in range(TRIES):
        assert code(client.post("/api/auth/signin", json=wrong)) == "bad_login"
    asked = len(fake.sent)
    upper = {**GOOD, "email": "Operator@Example.com"}
    assert code(client.post("/api/auth/signin", json=upper)) == "slow_down"
    assert len(fake.sent) == asked


def test_an_old_session_is_renewed_once_and_a_used_one_is_refused(cloud):
    client, fake = cloud
    client.post("/api/auth/signin", json=GOOD)
    fake.live.clear()
    assert client.post("/api/auth/session").status_code == 200
    fake.live.clear()
    fake.refresh.clear()
    assert code(client.post("/api/auth/session")) == "signed_out"


def test_supabase_being_down_is_not_signing_out(cloud):
    client, fake = cloud
    client.post("/api/auth/signin", json=GOOD)
    fake.down = True
    r = client.post("/api/auth/session")
    assert (r.status_code, code(r)) == (502, "accounts_down")
    # And a door that cannot be checked stays shut.
    assert client.post("/api/search", json={"text": "income"}).status_code == 502


def test_sign_up_rules(cloud):
    client, fake = cloud
    new = {**GOOD, "name": "Practice", "centre": ""}
    assert client.post("/api/auth/signup", json={**new, "password": "short"}).status_code == 422
    assert client.post("/api/auth/signup", json=new).json() == {"signed_in": True}
    fake.confirm = True
    r = client.post("/api/auth/signup", json=new)
    assert r.json() == {"signed_in": False}
    assert "set-cookie" not in r.headers


def test_a_refused_password_is_never_repeated_back(cloud):
    client, _ = cloud
    r = client.post("/api/auth/signup", json={**GOOD, "password": "s3cret", "name": "P"})
    assert "s3cret" not in r.text


def test_google_sign_in_is_tied_to_this_browser(cloud):
    client, fake = cloud
    r = client.get("/api/auth/google")
    query = parse_qs(urlsplit(r.headers["location"]).query)
    assert query["redirect_to"] == [BASE + "/api/auth/callback"]
    assert query["code_challenge_method"] == ["s256"]
    assert client.get("/api/auth/callback?code=abc").headers["location"] == "/"
    assert json.loads(fake.sent[-1].content)["auth_code"] == "abc"
    # The same link opened in another browser has no secret half.
    client.cookies.clear()
    asked = len(fake.sent)
    r = client.get("/api/auth/callback?code=abc")
    assert r.headers["location"] == "/signin/problem"
    assert len(fake.sent) == asked


def test_deleting_needs_a_session(cloud):
    client, fake = cloud
    assert code(client.post("/api/auth/delete")) == "signed_out"
    client.post("/api/auth/signin", json=GOOD)
    assert client.post("/api/auth/delete").json() == {"ok": True}
    assert fake.sent[-1].url.path == "/rest/v1/rpc/delete_account"


def test_without_supabase_accounts_stay_on_the_computer(tmp_path):
    config = Settings(_env_file=None, usage_file=tmp_path / "u.jsonl")  # type: ignore[call-arg]
    app = create_app(config, None, Official(False))
    client = TestClient(app, base_url=BASE, headers={"Origin": BASE, "X-SevaiDesk": "1"})
    assert client.get("/api/auth/options").json() == {"accounts": "device", "google": False}
    assert client.post("/api/auth/signin", json=GOOD).status_code == 404
    assert client.post("/api/search", json={"text": "income"}).status_code == 200


def test_hosted_app_does_not_fall_back_to_device_accounts(tmp_path, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    config = Settings(_env_file=None, usage_file=tmp_path / "u.jsonl")  # type: ignore[call-arg]
    client = TestClient(
        create_app(config, None, Official(False)),
        base_url=BASE,
        headers={"Origin": BASE, "X-SevaiDesk": "1"},
    )
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/auth/options").status_code == 503
    assert client.post("/api/search", json={"text": "income"}).status_code == 503
