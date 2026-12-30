import json
from functools import lru_cache
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration, loaded from environment variables / .env."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "ThinkFin Research Engine"
    environment: str = "development"
    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/thinkfin"
    # NoDecode: pydantic-settings' default env-var handling for list fields
    # requires strict JSON (e.g. '["a","b"]') and raises a startup-crashing
    # SettingsError on anything else — a one-character mistake in a host's
    # dashboard (missing bracket/quote) takes the whole app down. The
    # validator below also accepts a plain comma-separated string.
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]
    # Raise this whenever a stored metric's formula changes: figures saved
    # under an older version are then ignored straight away.
    # v0.2.0: capture ratios use average monthly returns.
    # v0.3.0: adds how many rising and falling months a fund beat its benchmark.
    analytics_version: str = "v0.3.0"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        value = value.strip()
        if value.startswith("["):
            return json.loads(value)
        return [origin.strip() for origin in value.split(",") if origin.strip()]

    # Annualized, decimal form (e.g. 0.07 = 7%). Used by the Sharpe ratio.
    # Documented assumption — see analytics/risk.py for methodology notes.
    risk_free_rate: float = 0.07

    # AI Explanation Layer (Phase 12) — reads only precomputed structured
    # facts, never computes a number itself (Rule 4). None by default: the
    # feature is architecturally complete but not enabled without a real
    # key. See docs/api.md for what "not configured" looks like at the API.
    anthropic_api_key: str | None = None
    ai_explanation_model: str = "claude-sonnet-5"

    # Benchmark Data Engine — "NSE" provider (data_pipeline/sources/
    # benchmarks/nse.py), served via niftyindices.com. A direct call to
    # nseindia.com's own API was tried first and confirmed (live, this
    # session) to return HTTP 403 -- blocked, not a transient failure --
    # so this provider was rewritten against niftyindices.com's own
    # "Historical Total Returns Index" endpoint instead, confirmed
    # end-to-end (request shape, response shape, and a real
    # ensure_benchmark_history() run against production) via live round
    # trips this session. See docs/data-sources.md section 4.
    benchmark_nse_provider_enabled: bool = True

    # Show the fund and benchmark returns from AMFI's fund-performance report.
    # Off until AMFI's permission to republish them is settled: its terms of
    # use allow personal, non-commercial use only.
    show_amfi_benchmark_returns: bool = False

    # Password for the private holdings upload page (/admin/holdings). The
    # page stays switched off until this is set to at least 16 characters.
    admin_password: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()
