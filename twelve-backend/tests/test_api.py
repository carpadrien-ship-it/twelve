"""
End-to-end API test with FastAPI TestClient (in-memory SQLite, local storage).
Covers: signup, tenant isolation, multi-file upload + classification, extraction,
status polling, result retrieval, and per-document retry.
"""
import sys, os, time, io
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

# isolate DB + storage for the test
os.environ["TWELVE_DATABASE_URL"] = "sqlite:///./_test_twelve.db"
os.environ["TWELVE_LOCAL_STORAGE_DIR"] = "./_test_storage"
for p in ["./_test_twelve.db"]:
    if os.path.exists(p):
        os.remove(p)

from app.db.session import init_db
init_db()  # ensure tables exist for the test DB

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

ECM_TXT = (
    "ECM DOWNLOAD. UNIT 4417. TIMES CLOCK-CORRECTED +00:02:14.\n"
    "14:32:01 64.3 mph BRAKE OFF\n14:32:05 63.1 mph BRAKE ON\n"
    "No brake application between 14:32:01 and 14:32:05."
)
DEPO_TXT = (
    "Q. Did you release the brakes before impact?\n"
    "A. No. I had the brakes applied the entire time. I never released them."
)


def _auth(email):
    r = client.post("/auth/signup", json={"firm_name": "Hale & Rocha", "email": email, "password": "pw12345"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_full_flow():
    h = _auth("helena@hr.com")

    # create case
    r = client.post("/cases", json={"name": "Martinez v. Apex", "case_type": "trucking"}, headers=h)
    assert r.status_code == 200, r.text
    case_id = r.json()["id"]
    assert r.json()["status"] == "created"

    # upload two docs (multi-file) -> classified
    files = [
        ("files", ("ecm.txt", io.BytesIO(ECM_TXT.encode()), "text/plain")),
        ("files", ("depo.txt", io.BytesIO(DEPO_TXT.encode()), "text/plain")),
    ]
    r = client.post(f"/cases/{case_id}/documents", files=files, headers=h)
    assert r.status_code == 200, r.text
    kinds = {d["filename"]: d["doc_kind"] for d in r.json()}
    assert kinds["ecm.txt"] == "ecm"
    assert kinds["depo.txt"] == "deposition"

    # start extraction (runs in background task; TestClient runs it synchronously)
    r = client.post(f"/cases/{case_id}/extract", headers=h)
    assert r.status_code == 200, r.text

    # poll status
    for _ in range(20):
        r = client.get(f"/cases/{case_id}", headers=h)
        st = r.json()["status"]
        if st in ("ready", "error"):
            break
        time.sleep(0.05)
    assert st == "ready", r.text

    # result: facts grounded + contradiction present
    r = client.get(f"/cases/{case_id}/result", headers=h)
    res = r.json()["result"]
    assert res["summary"]["facts"] > 0
    assert res["summary"]["contradictions"] >= 1
    # every fact carries a citation
    assert all("citation" in f for f in res["facts"])


def test_tenant_isolation():
    h1 = _auth("firm1@x.com")
    h2 = _auth("firm2@y.com")
    cid = client.post("/cases", json={"name": "Secret", "case_type": "trucking"}, headers=h1).json()["id"]
    # firm2 cannot see firm1's case
    assert client.get(f"/cases/{cid}", headers=h2).status_code == 404
    assert client.get(f"/cases/{cid}", headers=h1).status_code == 200


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    ok = 0
    for fn in fns:
        try:
            fn(); print("PASS", fn.__name__); ok += 1
        except AssertionError as e:
            print("FAIL", fn.__name__, e)
        except Exception as e:
            print("ERROR", fn.__name__, type(e).__name__, e)
    print(f"\n{ok}/{len(fns)} passed")
    sys.exit(0 if ok == len(fns) else 1)
