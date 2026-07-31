from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, tenant_filter
from app.db.session import get_db, SessionLocal
from app.db.models import Case, Firm, User
from app.services.billing import price_for, create_checkout_session, verify_webhook

router = APIRouter(prefix="/billing", tags=["billing"])


def _case(db: Session, user: User, case_id: str) -> Case:
    c = db.query(Case).filter(Case.id == case_id, tenant_filter(Case, user)).first()
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "case not found")
    return c


@router.get("/cases/{case_id}/quote")
def quote(case_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = _case(db, user, case_id)
    firm = db.get(Firm, user.firm_id)
    _, breakdown = price_for(case, firm)
    return {"case_id": case.id, "paid": case.paid, **breakdown}


@router.post("/cases/{case_id}/checkout")
def checkout(case_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = _case(db, user, case_id)
    firm = db.get(Firm, user.firm_id)
    if case.paid:
        return {"already_paid": True}
    out = create_checkout_session(case, firm)
    # billing disabled -> unlock now
    if out.get("unlocked"):
        case.paid = True
        case.price_cents = out["price"]["final_cents"]
        firm.paid_cases += 1
        db.commit()
    else:
        case.stripe_session_id = out.get("session_id")
        db.commit()
    return out


@router.post("/webhook")
async def webhook(request: Request):
    """Stripe calls this. Unlocks the case + increments the firm's paid counter."""
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        event = verify_webhook(payload, sig)
    except Exception as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"invalid webhook: {e}")

    if event["type"] == "checkout.session.completed":
        obj = event["data"]["object"]
        case_id = (obj.get("metadata") or {}).get("case_id") or obj.get("client_reference_id")
        db = SessionLocal()
        try:
            case = db.get(Case, case_id)
            if case and not case.paid:
                case.paid = True
                case.price_cents = obj.get("amount_total", 0)
                firm = db.get(Firm, case.firm_id)
                if firm:
                    firm.paid_cases += 1
                db.commit()
        finally:
            db.close()
    return {"received": True}
