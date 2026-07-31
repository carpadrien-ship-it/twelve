import sys, os, io, time
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

os.environ["TWELVE_DATABASE_URL"] = "sqlite:///./_test_billing.db"
os.environ["TWELVE_LOCAL_STORAGE_DIR"] = "./_test_billing_storage"
os.environ["TWELVE_BILLING_ENABLED"] = "false"   # billing off -> unlock free
for p in ["./_test_billing.db"]:
    if os.path.exists(p):
        os.remove(p)

from app.db.session import init_db
init_db()
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _auth(email):
    r = client.post("/auth/signup", json={"firm_name": "F", "email": email, "password": "pw12345"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _ready_case(h):
    cid = client.post("/cases", json={"name": "C", "case_type": "trucking"}, headers=h).json()["id"]
    files = [("files", ("ecm.txt", io.BytesIO(b"UNIT 4417 BRAKE OFF at 14:32:01 speed 64 mph here."), "text/plain"))]
    client.post(f"/cases/{cid}/documents", files=files, headers=h)
    client.post(f"/cases/{cid}/extract", headers=h)
    for _ in range(20):
        if client.get(f"/cases/{cid}", headers=h).json()["status"] in ("ready", "error"):
            break
        time.sleep(0.05)
    return cid


def test_quote_standard_tier():
    h = _auth("q@x.com")
    cid = _ready_case(h)
    q = client.get(f"/billing/cases/{cid}/quote", headers=h).json()
    assert q["tier"] == "standard"          # small doc -> standard
    assert q["final_cents"] == 190000
    assert q["discount_pct"] == 0


def test_checkout_unlocks_when_billing_disabled():
    h = _auth("u@x.com")
    cid = _ready_case(h)
    # result gate is open because billing disabled
    r = client.post(f"/billing/cases/{cid}/checkout", headers=h).json()
    assert r["unlocked"] is True
    # case now paid
    q = client.get(f"/billing/cases/{cid}/quote", headers=h).json()
    assert q["paid"] is True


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
