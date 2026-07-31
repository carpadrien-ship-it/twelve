"""
OAuth sign-in routes (step 6) — Google.

Kept in its own router so the tested email/password routes in api/auth.py are
untouched. A successful OAuth login issues the SAME app JWT as classic login,
via app.core.security.create_access_token.

Firm mapping = by verified email domain:
  * first user of a (non-public) domain  -> creates the Firm (role admin)
  * later users of the same domain        -> join that Firm (role user)
  * public providers (gmail.com, ...)     -> each user gets their own Firm
"""
from __future__ import annotations

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.api.schemas import TokenOut
from app.core.config import get_settings
from app.core.security import create_access_token, create_state_token, read_state_token
from app.db.models import Firm, Role, User
from app.db.session import get_db
from app.services import oauth as goauth

router = APIRouter(prefix="/auth/oauth/google", tags=["auth"])

# personal email providers: never merge these into a single shared firm
PUBLIC_EMAIL_DOMAINS = {
    "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com",
    "yahoo.com", "icloud.com", "proton.me", "protonmail.com", "aol.com",
}


def _settings():
    return get_settings()


def _require_google_config():
    s = _settings()
    if not s.oauth_google_client_id or not s.oauth_google_client_secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            "Google OAuth is not configured")
    return s


def _redirect_uri(request: Request) -> str:
    """Configured redirect URI, or derived from the incoming request."""
    s = _settings()
    if s.oauth_redirect_uri:
        return s.oauth_redirect_uri
    return str(request.url_for("oauth_google_callback"))


def _upsert_user(db: Session, *, email: str, sub: str, verified: bool) -> User:
    """Find-or-create the user, applying the by-domain firm mapping."""
    email = email.lower().strip()

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        # link the Google identity to the existing account (idempotent)
        existing.provider_sub = existing.provider_sub or sub
        existing.email_verified = existing.email_verified or verified
        db.commit()
        return existing

    domain = email.rsplit("@", 1)[-1]
    firm = None
    if domain not in PUBLIC_EMAIL_DOMAINS:
        firm = db.query(Firm).filter(Firm.domain == domain).first()

    if firm is None:
        firm = Firm(name=domain, domain=None if domain in PUBLIC_EMAIL_DOMAINS else domain)
        db.add(firm)
        db.flush()
        role = Role.ADMIN            # first user of a fresh firm is its admin
    else:
        role = Role.USER

    user = User(
        firm_id=firm.id, email=email, password_hash=None,
        auth_provider="google", provider_sub=sub, email_verified=verified,
        role=role,
    )
    db.add(user)
    db.commit()
    return user


@router.get("/login")
def google_login(request: Request):
    """Redirect the browser to Google's consent screen."""
    s = _require_google_config()
    redirect_uri = _redirect_uri(request)
    state = create_state_token(redirect_uri=redirect_uri)
    url = goauth.build_authorize_url(s.oauth_google_client_id, redirect_uri, state)
    return RedirectResponse(url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@router.get("/callback", name="oauth_google_callback", response_model=TokenOut)
def google_callback(request: Request, code: str | None = None, state: str | None = None,
                    error: str | None = None, db: Session = Depends(get_db)):
    s = _require_google_config()
    if error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"google returned: {error}")
    if not code or not state:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "missing code/state")

    # CSRF: the state must be one we signed and not expired
    try:
        state_claims = read_state_token(state)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid or expired state")

    # use the exact redirect_uri we started with (Google checks it matches)
    redirect_uri = state_claims.get("redirect_uri") or _redirect_uri(request)

    try:
        tokens = goauth.exchange_code(s.oauth_google_client_id, s.oauth_google_client_secret,
                                      code, redirect_uri)
        profile = goauth.fetch_userinfo(tokens["access_token"])
    except httpx.HTTPError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"google exchange failed: {e}")

    email = profile.get("email")
    sub = profile.get("sub")
    verified = bool(profile.get("email_verified"))
    if not email or not sub:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "google profile missing email/sub")
    if not verified:
        # by-domain firm mapping only makes sense for verified emails
        raise HTTPException(status.HTTP_403_FORBIDDEN, "google email is not verified")

    user = _upsert_user(db, email=email, sub=sub, verified=verified)
    token = create_access_token(user.id, user.firm_id, user.role.value)

    if s.oauth_post_login_redirect:
        sep = "&" if "?" in s.oauth_post_login_redirect else "?"
        return RedirectResponse(f"{s.oauth_post_login_redirect}{sep}token={token}",
                                status_code=status.HTTP_307_TEMPORARY_REDIRECT)
    return TokenOut(access_token=token)
