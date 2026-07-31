"""
Billing (Q). Per-case pricing based on document size, with a loyalty discount
that lowers the unit price as a firm processes more paid cases (reuse = cheaper).

Pricing:
  - < complex_page_threshold pages  -> price_standard_cents  (~$1,900)
  - >= threshold                    -> price_complex_cents   (~$4,500)
  - discount by firm.paid_cases:  >5 -> -15%,  >20 -> -25%

If billing_enabled is False (e.g. the first pilots / LOIs), cases unlock for free.
"""
from __future__ import annotations

from app.core.config import get_settings
from app.db.models import Case, Firm

_settings = get_settings()


def case_pages(case: Case) -> int:
    return sum(d.pages or 0 for d in case.documents)


def loyalty_discount(firm: Firm) -> float:
    n = firm.paid_cases
    if n >= 20:
        return _settings.loyalty_after_20_pct
    if n >= 5:
        return _settings.loyalty_after_5_pct
    return 0.0


def price_for(case: Case, firm: Firm) -> tuple[int, dict]:
    """Return (price_cents, breakdown)."""
    pages = case_pages(case)
    base = (_settings.price_complex_cents if pages >= _settings.complex_page_threshold
            else _settings.price_standard_cents)
    disc = loyalty_discount(firm)
    final = int(round(base * (1 - disc)))
    return final, {
        "pages": pages,
        "tier": "complex" if pages >= _settings.complex_page_threshold else "standard",
        "base_cents": base,
        "discount_pct": round(disc * 100),
        "final_cents": final,
    }


# --------------------------------------------------------------------------- #
# Stripe
# --------------------------------------------------------------------------- #
def _stripe():
    import stripe
    stripe.api_key = _settings.stripe_secret_key
    return stripe


def create_checkout_session(case: Case, firm: Firm) -> dict:
    price_cents, breakdown = price_for(case, firm)

    # billing off -> unlock immediately, no Stripe
    if not _settings.billing_enabled or not _settings.stripe_secret_key:
        return {"checkout_url": None, "unlocked": True, "price": breakdown}

    stripe = _stripe()
    session = stripe.checkout.Session.create(
        mode="payment",
        success_url=_settings.stripe_success_url + f"?case={case.id}",
        cancel_url=_settings.stripe_cancel_url + f"?case={case.id}",
        client_reference_id=case.id,
        metadata={"case_id": case.id, "firm_id": firm.id},
        line_items=[{
            "quantity": 1,
            "price_data": {
                "currency": "usd",
                "unit_amount": price_cents,
                "product_data": {
                    "name": f"Twelve — case analysis ({breakdown['tier']})",
                    "description": f"{breakdown['pages']} pages"
                                   + (f" · {breakdown['discount_pct']}% loyalty" if breakdown['discount_pct'] else ""),
                },
            },
        }],
    )
    return {"checkout_url": session.url, "unlocked": False, "price": breakdown,
            "session_id": session.id}


def verify_webhook(payload: bytes, sig_header: str):
    stripe = _stripe()
    return stripe.Webhook.construct_event(payload, sig_header, _settings.stripe_webhook_secret)
