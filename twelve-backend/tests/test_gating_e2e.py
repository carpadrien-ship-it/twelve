"""Step 7 — end-to-end payment gate through the HTTP layer:
extract is 402 while unpaid, then succeeds once the case is paid."""
import sys, os, io

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

os.environ.setdefault("TWELVE_DATABASE_URL", "sqlite:///./_test_gating_e2e.db")
os.environ.setdefault("TWELVE_LOCAL_STORAGE_DIR", "./_test_gating_e2e_storage")
os.environ.setdefault("TWELVE_BILLING_ENABLED", "false")   # checkout unlocks for free
for p in ["./_test_gating_e2e.db"]:
    if os.path.exists(p):
        os.remove(p)

from fastapi.testclient import TestClient

from app.db.session import init_db
init_db()
from app.main import app
import app.api.cases as cases_mod

client = TestClient(app)


class _BillingOn:
    billing_enabled = True


def _auth(email):
    r = client.post("/auth/signup", json={"firm_name": "F", "email": email, "password": "pw12345"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _case_with_doc(h):
    cid = client.post("/cases", json={"name": "C", "case_type": "trucking"}, headers=h).json()["id"]
    files = [("files", ("ecm.txt", io.BytesIO(b"UNIT 4417 BRAKE OFF at 14:32:01 speed 64 mph."), "text/plain"))]
    client.post(f"/cases/{cid}/documents", files=files, headers=h)
    return cid


def test_extract_blocked_until_paid(monkeypatch):
    h = _auth("gate-e2e@x.com")
    cid = _case_with_doc(h)

    # billing ON at the gate -> unpaid case cannot start extraction
    monkeypatch.setattr(cases_mod, "get_settings", lambda: _BillingOn())
    r = client.post(f"/cases/{cid}/extract", headers=h)
    assert r.status_code == 402, r.text

    # pay: with billing disabled globally, checkout unlocks the case for free
    paid = client.post(f"/billing/cases/{cid}/checkout", headers=h).json()
    assert paid.get("unlocked") is True

    # now the same gated endpoint lets it through
    r2 = client.post(f"/cases/{cid}/extract", headers=h)
    assert r2.status_code == 200, r2.text
    assert r2.json()["status"] in ("processing", "ready")
