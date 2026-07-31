# Twelve

Legal-tech platform that turns a case's documents into a **validated,
anti-hallucination fact base**, with multi-firm auth and per-case billing.

## Monorepo

| Package | What it is |
|---|---|
| [`twelve-extract/`](twelve-extract/) | The extraction pipeline (pure library). A fact is admitted only if its verbatim excerpt is grounded, in code, on the page it cites. |
| [`twelve-backend/`](twelve-backend/) | FastAPI API wrapping the pipeline: auth (email/password + Google OAuth), multi-tenancy, upload + classification, background extraction, Stripe billing. |
| [`twelve-app/`](twelve-app/) | Next.js 14 frontend. Standalone DEMO mode, or LIVE against the backend via `NEXT_PUBLIC_API_URL`. |

## Quickstart

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r twelve-backend/requirements.txt
pip install -e ./twelve-extract
cp twelve-backend/.env.example twelve-backend/.env
uvicorn app.main:app --reload --app-dir twelve-backend   # http://localhost:8000/docs
```

## Test

```bash
( cd twelve-extract && python -m pytest tests/ -q )   # 10 pass
( cd twelve-backend && python -m pytest tests/ -q )   # 14 pass
```

## Docs
- [`CLAUDE.md`](CLAUDE.md) — architecture, status, and what's left to build.
- [`DEPLOY.md`](DEPLOY.md) — production runbook (Railway, Google OAuth, Stripe).
