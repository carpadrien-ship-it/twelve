"""Step 6 — Google OAuth sign-in. Network is mocked; we assert the by-domain
firm mapping, verified-email requirement, and that a normal app JWT is issued."""
import sys, os, types

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

os.environ.setdefault("TWELVE_DATABASE_URL", "sqlite:///./_test_oauth.db")
os.environ.setdefault("TWELVE_LOCAL_STORAGE_DIR", "./_test_oauth_storage")
for p in ["./_test_oauth.db"]:
    if os.path.exists(p):
        os.remove(p)

import pytest
from fastapi.testclient import TestClient

from app.db.session import init_db
init_db()
from app.main import app
import app.api.oauth as oauth_api
from app.core.security import create_state_token, decode_token

client = TestClient(app)

REDIRECT = "https://api.test/auth/oauth/google/callback"


class _FakeSettings:
    oauth_google_client_id = "cid.apps.googleusercontent.com"
    oauth_google_client_secret = "secret"
    oauth_redirect_uri = REDIRECT
    oauth_post_login_redirect = None


def _configure(monkeypatch, profile):
    """Force OAuth to look configured and stub Google's network calls."""
    monkeypatch.setattr(oauth_api, "get_settings", lambda: _FakeSettings())
    monkeypatch.setattr("app.services.oauth.exchange_code",
                        lambda *a, **k: {"access_token": "AT"})
    monkeypatch.setattr("app.services.oauth.fetch_userinfo",
                        lambda *a, **k: profile)


def _callback(profile, monkeypatch):
    _configure(monkeypatch, profile)
    state = create_state_token(redirect_uri=REDIRECT)
    return client.get("/auth/oauth/google/callback",
                      params={"code": "abc", "state": state})


def test_first_user_of_domain_becomes_admin(monkeypatch):
    r = _callback({"email": "alice@cabinet-alpha.test", "sub": "g-1",
                   "email_verified": True}, monkeypatch)
    assert r.status_code == 200, r.text
    payload = decode_token(r.json()["access_token"])
    assert payload["role"] == "admin"
    globals()["_alpha_firm"] = payload["firm_id"]


def test_second_user_same_domain_joins_as_user(monkeypatch):
    r = _callback({"email": "bob@cabinet-alpha.test", "sub": "g-2",
                   "email_verified": True}, monkeypatch)
    assert r.status_code == 200, r.text
    payload = decode_token(r.json()["access_token"])
    assert payload["role"] == "user"
    assert payload["firm_id"] == globals()["_alpha_firm"]   # same firm, by domain


def test_unverified_email_is_rejected(monkeypatch):
    r = _callback({"email": "eve@cabinet-beta.test", "sub": "g-3",
                   "email_verified": False}, monkeypatch)
    assert r.status_code == 403


def test_public_domain_gets_its_own_firm(monkeypatch):
    r1 = _callback({"email": "x@gmail.com", "sub": "g-4",
                    "email_verified": True}, monkeypatch)
    r2 = _callback({"email": "y@gmail.com", "sub": "g-5",
                    "email_verified": True}, monkeypatch)
    assert r1.status_code == 200 and r2.status_code == 200
    f1 = decode_token(r1.json()["access_token"])["firm_id"]
    f2 = decode_token(r2.json()["access_token"])["firm_id"]
    assert f1 != f2                                          # not merged together


def test_bad_state_is_rejected(monkeypatch):
    _configure(monkeypatch, {"email": "z@cabinet-alpha.test", "sub": "g-6",
                             "email_verified": True})
    r = client.get("/auth/oauth/google/callback",
                   params={"code": "abc", "state": "not-a-valid-state"})
    assert r.status_code == 400


def test_login_redirects_to_google(monkeypatch):
    monkeypatch.setattr(oauth_api, "get_settings", lambda: _FakeSettings())
    r = client.get("/auth/oauth/google/login", follow_redirects=False)
    assert r.status_code == 307
    loc = r.headers["location"]
    assert loc.startswith("https://accounts.google.com/o/oauth2/v2/auth")
    assert "client_id=cid" in loc
    assert "state=" in loc
    assert "redirect_uri=" in loc


def test_oauth_only_user_cannot_password_login(monkeypatch):
    # user created via Google has no password hash -> password login must 401, not 500
    _callback({"email": "nopass@cabinet-gamma.com", "sub": "g-7",
               "email_verified": True}, monkeypatch)
    r = client.post("/auth/login",
                    json={"email": "nopass@cabinet-gamma.com", "password": "whatever"})
    assert r.status_code == 401


def test_routes_return_503_when_not_configured():
    # no monkeypatch: real settings have no Google creds in the test env
    r = client.get("/auth/oauth/google/login", follow_redirects=False)
    assert r.status_code == 503
