"""Runtime configuration (env-driven, sane local defaults)."""
from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="TWELVE_", env_file=".env", extra="ignore")

    # app
    env: str = "local"
    secret_key: str = "dev-secret-change-me"           # JWT signing
    access_token_ttl_min: int = 60 * 24

    # CORS: comma-separated allowed origins, or "*" for any. Tighten in prod,
    # e.g. TWELVE_CORS_ORIGINS=https://app.yourdomain.com
    cors_origins: str = "*"

    # database — Postgres in prod, SQLite for local/dev
    database_url: str = "sqlite:///./twelve.db"
    # auto-create tables on startup (create_all). Great for a fresh DB / local;
    # set False in prod and manage schema with Alembic (`alembic upgrade head`).
    auto_create_tables: bool = True

    # object storage (Cloudflare R2 / S3-compatible). If unset -> local disk.
    r2_endpoint: str | None = None
    r2_access_key: str | None = None
    r2_secret_key: str | None = None
    r2_bucket: str = "twelve-cases"
    local_storage_dir: str = "./_storage"

    # extraction
    live_extraction: bool = False                      # True -> real Claude
    anthropic_api_key: str | None = None

    # classification model
    classifier_model: str = "claude-sonnet-4-5"

    # --- oauth (Google) ---
    # Set these to enable "Sign in with Google". If unset, the OAuth routes
    # return 503 and only email/password auth is available.
    oauth_google_client_id: str | None = None
    oauth_google_client_secret: str | None = None
    # Exact redirect URI registered in the Google console, e.g.
    # https://api.yourdomain.com/auth/oauth/google/callback
    # If unset, it is derived from the incoming request URL.
    oauth_redirect_uri: str | None = None
    # Optional frontend URL to bounce back to after login; the JWT is appended
    # as ?token=<jwt>. If unset, the callback returns the token as JSON.
    oauth_post_login_redirect: str | None = None

    # --- billing (Stripe) ---
    stripe_secret_key: str | None = None
    stripe_webhook_secret: str | None = None
    stripe_success_url: str = "http://localhost:3000/billing/success"
    stripe_cancel_url: str = "http://localhost:3000/billing/cancel"
    billing_enabled: bool = False                      # if False, cases unlock free

    # per-case pricing (USD cents). Size = total pages across the case's documents.
    price_standard_cents: int = 190000                 # < complex_page_threshold
    price_complex_cents: int = 450000                  # >= complex_page_threshold
    complex_page_threshold: int = 1000

    # loyalty: unit price drops as a firm processes more paid cases (reuse discount)
    # tiers = (min_paid_cases_before_this_rate, discount_fraction)
    loyalty_after_5_pct: float = 0.15                  # -15% from the 6th case
    loyalty_after_20_pct: float = 0.25                 # -25% from the 21st case

    @property
    def is_production(self) -> bool:
        return self.env.lower() in ("prod", "production")

    @property
    def cors_origins_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def check_production_ready(self) -> None:
        """Fail fast on unsafe prod config. No-op outside production."""
        if not self.is_production:
            return
        weak = {"dev-secret-change-me", "change-me-to-a-long-random-string", ""}
        if self.secret_key in weak:
            raise RuntimeError(
                "TWELVE_SECRET_KEY must be set to a strong random value in production"
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
