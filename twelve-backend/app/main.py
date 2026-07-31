from __future__ import annotations

import sys, os
# allow importing the sibling twelve_extract package when run from a checkout
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "twelve-extract"))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.db.session import init_db
from app.api import auth, oauth, cases, billing, public

_settings = get_settings()

app = FastAPI(title="Twelve Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.cors_origins_list,   # "*" locally; tighten via TWELVE_CORS_ORIGINS
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(oauth.router)
app.include_router(cases.router)
app.include_router(billing.router)
app.include_router(public.router)


@app.on_event("startup")
def _startup():
    _settings.check_production_ready()   # fail fast on unsafe prod config
    if _settings.auto_create_tables:     # in prod, use Alembic instead
        init_db()


@app.get("/health")
def health():
    return {"status": "ok"}
