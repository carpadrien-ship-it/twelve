"""Access-log recording (data protection, R). Best-effort: a logging failure
must never break the request it is auditing."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models import AccessLog


def _client_ip(request) -> str | None:
    if request is None:
        return None
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else None


def record(db: Session, *, firm_id: str, user_email: str, action: str,
           case_id: str | None = None, detail: str | None = None, request=None) -> None:
    try:
        db.add(AccessLog(
            firm_id=firm_id, case_id=case_id, user_email=user_email,
            action=action, detail=detail, ip=_client_ip(request),
        ))
        db.commit()
    except Exception:
        db.rollback()
