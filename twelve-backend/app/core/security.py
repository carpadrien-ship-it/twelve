from __future__ import annotations

from datetime import datetime, timedelta, timezone

import bcrypt
from jose import jwt, JWTError

from app.core.config import get_settings

_settings = get_settings()
ALGO = "HS256"


def _clip(pw: str) -> bytes:
    # bcrypt hard-limits inputs to 72 bytes
    return pw.encode("utf-8")[:72]


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(_clip(pw), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str | None) -> bool:
    if not hashed:
        # OAuth-only accounts have no password hash -> password login must fail
        # cleanly (401), never raise.
        return False
    try:
        return bcrypt.checkpw(_clip(pw), hashed.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(sub: str, firm_id: str, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": sub, "firm_id": firm_id, "role": role,
        "iat": now, "exp": now + timedelta(minutes=_settings.access_token_ttl_min),
    }
    return jwt.encode(payload, _settings.secret_key, algorithm=ALGO)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, _settings.secret_key, algorithms=[ALGO])
    except JWTError as e:
        raise ValueError("invalid token") from e


# --------------------------------------------------------------------------- #
# OAuth CSRF state (short-lived, signed with the same secret)
# --------------------------------------------------------------------------- #
def create_state_token(ttl_seconds: int = 600, **claims) -> str:
    """Signed, short-lived token to carry OAuth `state` (CSRF protection)."""
    now = datetime.now(timezone.utc)
    payload = {"purpose": "oauth_state", "iat": now,
               "exp": now + timedelta(seconds=ttl_seconds), **claims}
    return jwt.encode(payload, _settings.secret_key, algorithm=ALGO)


def read_state_token(token: str) -> dict:
    """Verify a state token we issued. Raises ValueError if invalid/expired."""
    payload = decode_token(token)
    if payload.get("purpose") != "oauth_state":
        raise ValueError("invalid state")
    return payload
