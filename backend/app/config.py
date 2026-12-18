"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


INSECURE_SECRET_MARKERS = {
    "",
    "dev-only-change-before-production",
    "replace-with-a-secure-random-secret-key-at-least-32-chars",
    "changeme",
    "secret",
}


class Settings(BaseSettings):
    """Centralized settings loaded from environment variables with dev-only fallbacks."""

    app_name: str = "AgriFlow Intelligence"
    app_env: str = "development"
    debug: bool = False

    # PostgreSQL connection string in production; SQLite fallback only in development
    database_url: str = "sqlite:///./agriflow_dev.db"

    secret_key: str = "dev-only-change-before-production"
    access_token_expire_minutes: int = 720
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cors_origin_regex: str = ""

    # Initial bootstrap credentials (required via env vars in production; never hardcoded in prod)
    initial_admin_username: str = "admin"
    initial_admin_password: str = ""
    seed_demo_accounts: bool = False
    seed_sample_data: bool = False
    initial_farmer_password: str = ""
    initial_buyer_password: str = ""

    llm_api_key: str = ""
    llm_model: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"

    @property
    def cors_origin_list(self) -> List[str]:
        origins: List[str] = []
        for raw in self.cors_origins.split(","):
            cleaned = raw.strip().rstrip("/")
            if cleaned:
                origins.append(cleaned)
        return origins

    def validate_production_config(self) -> None:
        """Fail fast in production if critical secrets or origins are insecure/missing."""
        if not self.is_production:
            return
        key = (self.secret_key or "").strip()
        if key in INSECURE_SECRET_MARKERS or len(key) < 32:
            raise RuntimeError(
                "Production startup blocked: set a strong SECRET_KEY environment variable (at least 32 characters)."
            )
        db_url = (self.database_url or "").strip()
        if not db_url.startswith(("postgres://", "postgresql://", "postgresql+psycopg2://")):
            raise RuntimeError(
                "Production startup blocked: DATABASE_URL must point to PostgreSQL in production."
            )
        if not self.cors_origin_list and not (self.cors_origin_regex or "").strip():
            raise RuntimeError(
                "Production startup blocked: set CORS_ORIGINS to your Vercel frontend URL."
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
