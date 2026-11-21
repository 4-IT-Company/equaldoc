"""
Configuration settings for Equadoc Worker Service.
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
    vision_model: str = "gemini-2.5-flash"

    vision_cache_dir: str = str(WORKER_DIR / ".cache")
    vision_max_concurrency: int = 4
    vision_timeout_seconds: float = 30.0

    max_upload_mb: int = 50
    cors_origins: str = "*"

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
