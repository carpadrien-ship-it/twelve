from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, EmailStr


class SignupIn(BaseModel):
    firm_name: str
    email: EmailStr
    password: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class CaseCreateIn(BaseModel):
    name: str
    case_type: str = "trucking"


class DocumentOut(BaseModel):
    id: str
    filename: str
    doc_kind: str
    pages: int
    status: str
    error: str | None = None


class CaseOut(BaseModel):
    id: str
    name: str
    case_type: str
    status: str
    progress: int
    error: str | None = None
    documents: list[DocumentOut] = []
    created_at: datetime


class CaseResultOut(BaseModel):
    id: str
    status: str
    result: dict | None = None
