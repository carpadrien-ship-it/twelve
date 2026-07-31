# CLAUDE.md — Twelve monorepo

Guidance for working in this repository (architecture, what's done & tested,
what's left). Legal-tech platform: turns a legal case's documents into a
**validated, anti-hallucination fact base**, with multi-firm auth and per-case
billing.

## Layout

```
<repo-root>/
  twelve-extract/    extraction pipeline — pure library, no web framework
  twelve-backend/    FastAPI API that wraps the pipeline into a product
  twelve-app/        Next.js 14 frontend (DEMO golden set, or LIVE via API)
  DEPLOY.md          production runbook (Railway / Vercel / Google / Stripe)
```

`twelve-backend` imports `twelve-extract` as a **sibling package**. Two things
make that work:
- `twelve-backend/app/main.py` prepends `../twelve-extract` to `sys.path` (for a
  raw checkout), and
- the Docker image `pip install -e`s the package (needs
  `twelve-extract/pyproject.toml`, which now exists).
Keep the two folders siblings and named exactly `twelve-backend` /
`twelve-extract`.

## twelve-extract (the core — DO NOT casually modify)

The anti-hallucination guarantee is **structural**: a fact is admitted only if
its verbatim excerpt is located, in code, on the page it cites
(`grounding.py`). Key modules: `pipeline.py` (orchestration), `schema.py`
(pydantic types), `chunking.py`, `entities.py`, `contradictions.py`,
`grounding.py`, `llm.py` (`AnthropicClient` for prod, `MockClient` for
offline/deterministic tests). This code is tested (`tests/test_pipeline.py`,
10 tests) and is the product's moat — treat it as stable.

## twelve-backend

FastAPI app. SQLAlchemy 2 models, SQLite by default / Postgres in prod, storage
on local disk or R2/S3.

- **Auth (`api/auth.py`, `core/security.py`, `api/deps.py`)** — email/password,
  JWT (HS256, python-jose), bcrypt. Strict multi-tenancy: every row carries
  `firm_id`; all reads filter on the caller's firm.
- **OAuth Google (`api/oauth.py`, `services/oauth.py`)** — `/auth/oauth/google/
  login` + `/callback`. Issues the SAME app JWT. Firm mapping by **verified
  email domain**; public providers get their own firm. `503` when unconfigured.
- **Cases (`api/cases.py`)** — create case, multi-file upload with
  auto-classification (`services/ingest.py`), background extraction
  (`services/extraction.py` bridges DB ⇄ pipeline; per-doc failures are isolated).
- **Billing (`api/billing.py`, `services/billing.py`)** — per-case pricing by
  page count + loyalty discounts; Stripe checkout; webhook `POST /billing/
  webhook`. Payment gate: `POST /cases/{id}/extract` returns **402** when
  billing is enabled and the case is unpaid (pay-to-run), plus a net on
  `GET /cases/{id}/result`.
- **Config (`core/config.py`)** — all settings are env vars with the `TWELVE_`
  prefix; sane local defaults. `check_production_ready()` refuses to boot in
  production with a default `SECRET_KEY`.

### API surface
```
POST /auth/signup · /auth/login
GET  /auth/oauth/google/login · /auth/oauth/google/callback
POST /cases · GET /cases · GET /cases/{id}
POST /cases/{id}/documents · POST /cases/{id}/extract · POST /cases/{id}/add-documents
GET  /cases/{id}/result · POST /cases/{id}/documents/{doc_id}/retry
DELETE /cases/{id} · GET /cases/{id}/access-log · GET /cases/{id}/report.pdf
GET  /billing/cases/{id}/quote · POST /billing/cases/{id}/checkout · POST /billing/webhook
GET  /public/sample-case · GET /health
```

## Run & test

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r twelve-backend/requirements.txt && pip install -e ./twelve-extract
( cd twelve-extract && python -m pytest tests/ -q )   # 10 pass
( cd twelve-backend && python -m pytest tests/ -q )   # 14 pass
uvicorn app.main:app --reload --app-dir twelve-backend
```

## Status

**Done & tested**
- Extraction pipeline (anti-hallucination), multi-firm email/password auth,
  tenant isolation, upload + classification, robust background extraction,
  per-case billing + loyalty, Stripe webhook, `/health`.
- **Step 6** — Google OAuth (by-domain firm mapping). Tests: `test_oauth.py` (6).
- **Step 7** — payment gate before extraction. Tests: `test_gating.py` (3).
- Deployment unblocked: `twelve-extract/pyproject.toml`, `$PORT`-aware
  Dockerfile, CORS allow-list, prod secret guard.

**Done & tested (frontend integration)**
- **`twelve-app` frontend** (Next.js 14, `npm run build` passes). DEMO mode
  standalone; LIVE mode against the backend via `NEXT_PUBLIC_API_URL`. **Full
  LIVE parity**: auth, cases, upload, extract, result (data shapes match
  `twelve_extract` exactly), `add-documents`, `delete` + `access-log` audit
  trail (R), server-side `report.pdf` (O), public `sample-case` (V). Google
  button starts the backend OAuth and the app captures the returned `?token=`
  (set `TWELVE_OAUTH_POST_LOGIN_REDIRECT` to the frontend URL).

**Left to do**
- **Migrations**: **Alembic is set up** (`twelve-backend/migrations/`, initial
  revision covers the full schema incl. OAuth columns). Locally, startup
  `init_db()` still runs `create_all` (`TWELVE_AUTO_CREATE_TABLES=true`). In
  prod set it to `false` and run `alembic upgrade head`; for an existing DB use
  `alembic stamp head` once. Future schema changes:
  `alembic revision --autogenerate`.
- **Real PDFs**: `services/ingest.py` splits PDF pages only if PyMuPDF is
  installed (uncomment `pymupdf` in requirements); otherwise a PDF becomes one
  blob (skews page counts → billing tier).
- **Durable jobs**: extraction runs in a FastAPI `BackgroundTask`; swap for
  Celery for minutes-long, retried jobs.
- Persistent object storage (R2/S3) — Railway disk is ephemeral.

## Conventions
- Don't modify the tested pipeline / billing / multi-tenant auth logic without
  discussing first. New auth providers and gates go in their own modules
  (`api/oauth.py`) rather than editing `api/auth.py`.
- Every setting is an env var (`TWELVE_*`); never hard-code secrets or URLs.
