"""Live-parity endpoints for the frontend: add-documents, delete + access-log
(R), report.pdf (O), public sample case (V)."""
import sys, os, io

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

os.environ.setdefault("TWELVE_DATABASE_URL", "sqlite:///./_test_endpoints.db")
os.environ.setdefault("TWELVE_LOCAL_STORAGE_DIR", "./_test_endpoints_storage")
for p in ["./_test_endpoints.db"]:
    if os.path.exists(p):
        os.remove(p)

from fastapi.testclient import TestClient

from app.db.session import init_db
init_db()
from app.main import app

client = TestClient(app)


def _auth(email):
    r = client.post("/auth/signup", json={"firm_name": "F", "email": email, "password": "pw12345"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _case(h):
    return client.post("/cases", json={"name": "C", "case_type": "trucking"}, headers=h).json()["id"]


def _file(name="ecm.txt", body=b"UNIT 4417 BRAKE OFF at 14:32:01 speed 64 mph."):
    return [("files", (name, io.BytesIO(body), "text/plain"))]


def test_add_documents_returns_case():
    h = _auth("add@x.com"); cid = _case(h)
    r = client.post(f"/cases/{cid}/add-documents", files=_file(), headers=h)
    assert r.status_code == 200
    assert len(r.json()["documents"]) == 1


def test_access_log_records_actions():
    h = _auth("log@x.com"); cid = _case(h)
    client.post(f"/cases/{cid}/add-documents", files=_file(), headers=h)
    rows = client.get(f"/cases/{cid}/access-log", headers=h).json()
    actions = {row["action"] for row in rows}
    assert "create_case" in actions and "add_documents" in actions


def test_report_pdf():
    h = _auth("pdf@x.com"); cid = _case(h)
    client.post(f"/cases/{cid}/add-documents", files=_file(), headers=h)
    r = client.get(f"/cases/{cid}/report.pdf", headers=h)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert r.content[:4] == b"%PDF"


def test_delete_case_and_isolation():
    h = _auth("del@x.com"); cid = _case(h)
    # another firm cannot delete it
    h2 = _auth("intruder@y.com")
    assert client.delete(f"/cases/{cid}", headers=h2).status_code == 404
    # owner can
    assert client.delete(f"/cases/{cid}", headers=h).json() == {"deleted": True}
    assert client.get(f"/cases/{cid}", headers=h).status_code == 404


def test_public_sample_case_no_auth():
    r = client.get("/public/sample-case")   # no Authorization header
    assert r.status_code == 200
    body = r.json()
    assert body["readonly"] is True
    assert body["status"] == "ready"
    assert len(body["result"]["facts"]) >= 1
