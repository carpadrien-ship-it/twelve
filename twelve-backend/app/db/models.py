"""
SQLAlchemy models. Strict multi-tenancy: every row that belongs to a firm carries
`firm_id`, and all queries filter on it (see api/deps.py: tenant scoping).
"""
from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum

from sqlalchemy import (
    String, Integer, Float, Boolean, DateTime, ForeignKey, Text, JSON, Enum as SAEnum,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _uuid() -> str:
    return uuid.uuid4().hex


class Base(DeclarativeBase):
    pass


class Role(str, Enum):
    ADMIN = "admin"        # firm admin
    USER = "user"


class CaseStatus(str, Enum):
    CREATED = "created"
    UPLOADING = "uploading"
    PROCESSING = "processing"
    READY = "ready"
    ERROR = "error"


class DocStatus(str, Enum):
    UPLOADED = "uploaded"
    CLASSIFYING = "classifying"
    PROCESSING = "processing"
    DONE = "done"
    ERROR = "error"


class Firm(Base):
    __tablename__ = "firms"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(200))
    # email domain that auto-joins new OAuth users to this firm (nullable for
    # firms created via classic email/password signup)
    domain: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    paid_cases: Mapped[int] = mapped_column(Integer, default=0)   # drives loyalty discount
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    firm_id: Mapped[str] = mapped_column(ForeignKey("firms.id"), index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    # nullable: OAuth-only users have no password
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # "password" (classic signup) or an OAuth provider name, e.g. "google"
    auth_provider: Mapped[str] = mapped_column(String(20), default="password")
    # stable subject id from the OAuth provider (Google `sub`); null for password users
    provider_sub: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    role: Mapped[Role] = mapped_column(SAEnum(Role), default=Role.USER)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Case(Base):
    __tablename__ = "cases"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    firm_id: Mapped[str] = mapped_column(ForeignKey("firms.id"), index=True)
    name: Mapped[str] = mapped_column(String(300))
    case_type: Mapped[str] = mapped_column(String(80), default="trucking")
    status: Mapped[CaseStatus] = mapped_column(SAEnum(CaseStatus), default=CaseStatus.CREATED)
    progress: Mapped[int] = mapped_column(Integer, default=0)          # 0..100
    meta: Mapped[dict] = mapped_column(JSON, default=dict)
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)   # ExtractionResult json
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    # billing
    paid: Mapped[bool] = mapped_column(Boolean, default=False)
    price_cents: Mapped[int] = mapped_column(Integer, default=0)
    stripe_session_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    documents: Mapped[list["Document"]] = relationship(back_populates="case", cascade="all, delete-orphan")


class AccessLog(Base):
    """Audit trail for data-protection (R): who touched a case, when, from where."""
    __tablename__ = "access_logs"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    firm_id: Mapped[str] = mapped_column(ForeignKey("firms.id"), index=True)
    case_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    user_email: Mapped[str] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    firm_id: Mapped[str] = mapped_column(ForeignKey("firms.id"), index=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    filename: Mapped[str] = mapped_column(String(400))
    storage_key: Mapped[str] = mapped_column(String(500))              # R2/local key
    doc_kind: Mapped[str] = mapped_column(String(40), default="other") # classified type
    bates_prefix: Mapped[str] = mapped_column(String(40), default="DOC")
    pages: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[DocStatus] = mapped_column(SAEnum(DocStatus), default=DocStatus.UPLOADED)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    case: Mapped["Case"] = relationship(back_populates="documents")
