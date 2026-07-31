from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.schemas import SignupIn, LoginIn, TokenOut
from app.core.security import hash_password, verify_password, create_access_token
from app.db.session import get_db
from app.db.models import Firm, User, Role

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", response_model=TokenOut)
def signup(body: SignupIn, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "email already registered")
    firm = Firm(name=body.firm_name)
    db.add(firm); db.flush()
    user = User(firm_id=firm.id, email=body.email,
                password_hash=hash_password(body.password), role=Role.ADMIN)
    db.add(user); db.commit()
    return TokenOut(access_token=create_access_token(user.id, firm.id, user.role.value))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad credentials")
    return TokenOut(access_token=create_access_token(user.id, user.firm_id, user.role.value))
