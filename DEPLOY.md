# Twelve — production deployment runbook

Monorepo layout (the backend imports the extraction core as a **sibling**):

```
<repo-root>/
  twelve-backend/    FastAPI API (auth, upload+classify, extraction, billing, OAuth)
  twelve-extract/    extraction pipeline (installed as a package)
  Dockerfile         -> twelve-backend/Dockerfile  (build context = repo root)
```

> The whole app is the backend + the extraction core. There is **no frontend
> (`twelve-app`) in this repo** — the Stripe/OAuth redirect URLs below assume a
> frontend you host separately (or you can point them at the API for testing).

---

## 1. Railway (or any Docker host)

The Dockerfile lives in `twelve-backend/` but **copies `twelve-extract` from the
repo root**, so the build context must be the **repository root**.

- **Root Directory**: repo root (NOT `twelve-backend/`).
- **Dockerfile Path**: `twelve-backend/Dockerfile`.
- **Start command**: none needed — the image's `CMD` runs uvicorn and honours
  Railway's injected `$PORT`.
- **Healthcheck path**: `/health` (returns `{"status":"ok"}`).

Local equivalent, to prove the build before deploying:

```bash
# from the repo root
docker build -f twelve-backend/Dockerfile -t twelve-backend .
docker run -p 8000:8000 --env-file twelve-backend/.env twelve-backend
```

### Database
Add a **Postgres** plugin and set `TWELVE_DATABASE_URL` to its connection
string in the `postgresql+psycopg://…` form. The `psycopg` driver ships in
`requirements.txt` by default (add `boto3` if you use R2/S3).

**Schema — use Alembic in prod:**
```bash
# from twelve-backend/, with TWELVE_DATABASE_URL pointing at Postgres
alembic upgrade head
```
Set `TWELVE_AUTO_CREATE_TABLES=false` in prod so the app does **not** also run
`create_all` on startup — Alembic owns the schema. (Locally, the default
`true` auto-creates tables so you can run without Alembic.)

- **Fresh database** → `alembic upgrade head` creates everything.
- **Existing database already created by `create_all`** → `alembic stamp head`
  once to adopt Alembic without re-running the initial migration, then use
  `alembic revision --autogenerate` + `alembic upgrade head` for future changes.

---

## 2. Environment variables

Full list is in `twelve-backend/.env.example`. The ones that matter in prod:

| Variable | Required | Notes |
|---|---|---|
| `TWELVE_ENV` | yes | set to `production` (enables the secret-key safety check) |
| `TWELVE_SECRET_KEY` | **yes** | long random string; signs JWTs. App refuses to start in prod with the default |
| `TWELVE_CORS_ORIGINS` | recommended | your frontend origin, e.g. `https://app.yourdomain.com` |
| `TWELVE_DATABASE_URL` | yes | Postgres URL |
| `TWELVE_R2_ENDPOINT` / `_ACCESS_KEY` / `_SECRET_KEY` / `_BUCKET` | if using R2/S3 | else files go to local disk (ephemeral on Railway!) |
| `TWELVE_LIVE_EXTRACTION` | for real extraction | `true` + `TWELVE_ANTHROPIC_API_KEY` to use Claude; otherwise the deterministic MockClient runs |
| `TWELVE_ANTHROPIC_API_KEY` | if live | `sk-ant-...` |
| `TWELVE_BILLING_ENABLED` | for paid mode | `false` = free unlock (pilots/LOIs); `true` = require payment before extraction |
| `TWELVE_STRIPE_SECRET_KEY` | if billing | `sk_live_...` |
| `TWELVE_STRIPE_WEBHOOK_SECRET` | if billing | `whsec_...` (see §4) |
| `TWELVE_STRIPE_SUCCESS_URL` / `_CANCEL_URL` | if billing | your frontend URLs |
| `TWELVE_OAUTH_GOOGLE_CLIENT_ID` / `_SECRET` | if Google login | see §3 |
| `TWELVE_OAUTH_REDIRECT_URI` | if Google login | must match Google exactly (see §3) |
| `TWELVE_OAUTH_POST_LOGIN_REDIRECT` | optional | frontend URL; JWT appended as `?token=...` |

> **Storage note:** Railway's container disk is ephemeral. For anything beyond a
> quick demo, configure R2/S3 so uploaded documents survive restarts.

---

## 3. Google OAuth ("Sign in with Google")

In **Google Cloud Console → APIs & Services → Credentials**:

1. Create an **OAuth client ID** of type **Web application**.
2. Under **Authorized redirect URIs**, add **exactly**:
   ```
   https://<your-api-domain>/auth/oauth/google/callback
   ```
3. Copy the **Client ID** and **Client secret** into
   `TWELVE_OAUTH_GOOGLE_CLIENT_ID` / `TWELVE_OAUTH_GOOGLE_CLIENT_SECRET`.
4. Set `TWELVE_OAUTH_REDIRECT_URI` to the **same** URL as in step 2.

Login flow to test: open `https://<your-api-domain>/auth/oauth/google/login` →
Google consent → the callback returns an app JWT (or redirects to
`TWELVE_OAUTH_POST_LOGIN_REDIRECT?token=...` if set).

**Firm mapping is by verified email domain:** the first user of a company
domain creates the firm (admin); later users of the same domain join it. Public
providers (gmail.com, outlook.com, …) each get their own firm. Only verified
emails are accepted.

If the OAuth env vars are unset, the `/auth/oauth/google/*` routes return `503`
and only email/password auth is active — safe to ship without Google first.

---

## 4. Stripe billing

1. **Stripe Dashboard → Developers → Webhooks → Add endpoint**:
   ```
   https://<your-api-domain>/billing/webhook
   ```
   Subscribe to the event **`checkout.session.completed`**.
2. Copy the endpoint's **Signing secret** (`whsec_...`) into
   `TWELVE_STRIPE_WEBHOOK_SECRET`.
3. Set `TWELVE_STRIPE_SECRET_KEY` (`sk_live_...`) and `TWELVE_BILLING_ENABLED=true`.

With billing enabled, `POST /cases/{id}/extract` returns **402** until the case
is paid (pay-to-run). With billing disabled, cases unlock for free.

---

## 5. Frontend (`twelve-app` on Vercel)

Next.js 14 app. Import `twelve-app/` as a Vercel project (zero-config) or
`cd twelve-app && vercel`.

- Set **`NEXT_PUBLIC_API_URL`** to your backend URL (e.g. `https://api.yourdomain.com`).
  Unset ⇒ the app runs the standalone DEMO (Martinez golden set); set ⇒ LIVE mode.
- Back on the backend, add the Vercel origin to **`TWELVE_CORS_ORIGINS`**
  (e.g. `https://app.yourdomain.com`).
- Point `TWELVE_STRIPE_SUCCESS_URL` / `_CANCEL_URL` and
  `TWELVE_OAUTH_POST_LOGIN_REDIRECT` at this frontend.

The core LIVE path (login, cases, upload, extract, result) is backed by the API
today. Some UI actions call endpoints not yet implemented server-side (delete,
access-log, server PDF, public sample, add-documents) — see `CLAUDE.md`.

## 6. Go-live checklist

- [ ] Railway: Root Directory = repo root, Dockerfile = `twelve-backend/Dockerfile`, healthcheck `/health`.
- [ ] Postgres attached; `TWELVE_DATABASE_URL` set; `TWELVE_AUTO_CREATE_TABLES=false` + `alembic upgrade head` run.
- [ ] `TWELVE_ENV=production` and a strong `TWELVE_SECRET_KEY`.
- [ ] `TWELVE_CORS_ORIGINS` set to the real frontend origin.
- [ ] R2/S3 configured (uploads must persist).
- [ ] Google: redirect URI registered and matching `TWELVE_OAUTH_REDIRECT_URI`.
- [ ] Stripe: webhook `POST /billing/webhook` registered, secret set, `TWELVE_BILLING_ENABLED=true`.
- [ ] Frontend on Vercel: `NEXT_PUBLIC_API_URL` set; its origin added to `TWELVE_CORS_ORIGINS`.
- [ ] Smoke test: `/health`, signup/login, Google login, upload → extract → result, checkout → webhook unlocks the case.

---

## Run & test locally

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r twelve-backend/requirements.txt
pip install -e ./twelve-extract
cp twelve-backend/.env.example twelve-backend/.env
uvicorn app.main:app --reload --app-dir twelve-backend      # http://localhost:8000/docs

# tests
( cd twelve-extract && python -m pytest tests/ -q )
( cd twelve-backend && python -m pytest tests/ -q )
```
