# twelve-backend

FastAPI backend wiring the `twelve_extract` pipeline to a real app: **auth +
multi-tenancy (C)**, **drag-&-drop multi-upload with auto document-classification
(E)**, storage (R2/local), case dashboard state, and background extraction (A).

## Run locally

```bash
pip install -r requirements.txt
pip install -e ../twelve-extract        # the extraction core (sibling package)
cp .env.example .env
uvicorn app.main:app --reload
# docs at http://localhost:8000/docs
```

SQLite + local disk by default — no external services needed to run or test.

## Flow (maps to your A–I)

```
POST /auth/signup            create firm + admin, returns JWT           (C)
POST /auth/login             JWT

POST /cases                  create a case                              (D)
POST /cases/{id}/documents   multi-file upload; each file classified    (E)
POST /cases/{id}/extract     kicks off extraction (background task)     (A)
GET  /cases/{id}             status + progress + per-doc status         (D, I)
GET  /cases/{id}/result      validated facts / entities / contradictions
POST /cases/{id}/documents/{doc_id}/retry   relaunch one failed doc     (I)
```

- **Multi-tenancy (C):** every row carries `firm_id`; all reads filter on the
  caller's firm. A firm cannot see another firm's cases (tested).
- **Classification (E):** `services/ingest.py` — live (Claude) or deterministic
  keyword classifier; returns one of the pipeline's `DocKind`s.
- **Extraction (A):** `services/extraction.py` runs `twelve_extract` per case,
  updating `progress` and per-document status. A failing document is marked
  `error` and skipped; the case still completes (robustness, I).
- **Storage:** `storage/store.py` — Cloudflare R2/S3 when configured, else disk.

## Production notes

- Set `TWELVE_DATABASE_URL` to Postgres and `TWELVE_R2_*` for R2.
- Swap the `BackgroundTasks` call in `api/cases.py` for a **Celery** task
  (`extract_case_task.delay(...)`) for durable, retried, minutes-long jobs.
- Set `TWELVE_LIVE_EXTRACTION=true` + `TWELVE_ANTHROPIC_API_KEY` for real Claude.

## Test

```bash
python tests/test_api.py     # signup, tenant isolation, upload+classify, extract, result
```

## Layout

```
app/
  main.py              FastAPI app + startup
  core/                config, security (JWT + bcrypt)
  db/                  SQLAlchemy models (firm_id everywhere) + session
  storage/             R2/S3 or local disk
  services/            ingest (parse+classify) · extraction (runs the pipeline)
  api/                 auth · cases · deps (tenant scoping) · schemas
```
