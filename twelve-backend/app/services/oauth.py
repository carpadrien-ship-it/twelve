"""
Google OAuth 2.0 / OpenID Connect helper (step 6).

Thin, dependency-light wrapper over Google's endpoints using httpx (already a
backend dependency). No new packages required. The API layer (api/oauth.py)
turns the returned profile into a firm-scoped User and mints the SAME app JWT
that email/password login issues, so nothing downstream changes.
"""
from __future__ import annotations

from urllib.parse import urlencode

import httpx

GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo"

SCOPES = "openid email profile"


def build_authorize_url(client_id: str, redirect_uri: str, state: str) -> str:
    """URL to send the user's browser to for Google consent."""
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": SCOPES,
        "state": state,
        "access_type": "online",
        "prompt": "select_account",
        # ask Google to include email/email_verified in the id_token/userinfo
        "include_granted_scopes": "true",
    }
    return f"{GOOGLE_AUTH_ENDPOINT}?{urlencode(params)}"


def exchange_code(client_id: str, client_secret: str, code: str, redirect_uri: str) -> dict:
    """Exchange the authorization code for tokens. Raises on non-2xx."""
    resp = httpx.post(
        GOOGLE_TOKEN_ENDPOINT,
        data={
            "client_id": client_id,
            "client_secret": client_secret,
            "code": code,
            "grant_type": "authorization_code",
            "redirect_uri": redirect_uri,
        },
        timeout=15.0,
    )
    resp.raise_for_status()
    return resp.json()


def fetch_userinfo(access_token: str) -> dict:
    """Fetch the OIDC userinfo (email, email_verified, sub, hd, name)."""
    resp = httpx.get(
        GOOGLE_USERINFO_ENDPOINT,
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=15.0,
    )
    resp.raise_for_status()
    return resp.json()
