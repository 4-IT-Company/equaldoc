"""
Configuration settings for EqualDoc Worker Service.
"""

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict
import logging

logger = logging.getLogger("equadoc-worker.config")

WORKER_DIR = Path(__file__).resolve().parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(WORKER_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    vision_provider: str = "mock"  # "gemini" | "mock"
    gemini_api_key: str = ""
    vision_model: str = "gemini-3.5-flash-lite"
    # Gemini thinking level ("low", "medium", "high"; "minimal" on models that offer it).
    # Empty keeps the model default. Thinking tokens are billed as output tokens.
    vision_thinking_level: str = ""
    # Tried once when the primary model is overloaded (429/5xx after its retries) or times out.
    # A different model has separate capacity. Empty disables the fallback.
    vision_fallback_model: str = "gemini-3.8-flash"
    vision_fallback_thinking_level: str = "low"

    vision_cache_dir: str = str(WORKER_DIR / ".cache")
    vision_max_concurrency: int = 4
    vision_timeout_seconds: float = 30.0
    # Total Vision time inside one /worker/inspect call; pictures left over go back undrafted.
    vision_budget_seconds: float = 75.0

    max_upload_mb: int = 50
    cors_origins: str = "*"

    # Shared secret the web app sends as "Authorization: Bearer <token>" on every
    # /worker/* call. Empty disables the check (local development only): any
    # public deployment must set it, because /worker/* can spend Gemini quota.
    worker_api_token: str = ""

    @property
    def auth_enabled(self) -> bool:
        return bool(self.worker_api_token.strip())

    @property
    def effective_vision_provider(self) -> str:
        provider = (self.vision_provider or "mock").strip().lower()
        if provider == "gemini" and not self.gemini_api_key.strip():
            logger.warning(
                "VISION_PROVIDER=gemini selected but GEMINI_API_KEY is empty; "
                "falling back to 'mock' provider."
            )
            return "mock"
        if provider not in ("gemini", "mock"):
            logger.warning(f"Unknown VISION_PROVIDER={provider!r}; falling back to 'mock'.")
            return "mock"
        return provider

    @property
    def cache_dir_path(self) -> Path:
        p = Path(self.vision_cache_dir)
        if not p.is_absolute():
            p = WORKER_DIR / p
        return p

    @property
    def cors_origin_list(self) -> List[str]:
        raw = (self.cors_origins or "*").strip()
        if raw == "*":
            return ["*"]
        return [item.strip() for item in raw.split(",") if item.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


settings = Settings()
