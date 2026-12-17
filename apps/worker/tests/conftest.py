"""Pytest fixtures and path setup for Equadoc Worker tests."""

import sys
from pathlib import Path
import pytest

WORKER_DIR = Path(__file__).resolve().parents[1]
if str(WORKER_DIR) not in sys.path:
    sys.path.insert(0, str(WORKER_DIR))


@pytest.fixture(autouse=True)
def isolated_vision_cache(tmp_path, monkeypatch):
    """Ensure tests run in deterministic mock mode with an isolated temp cache."""
    import main
    from config import Settings
    from services.vision import VisionService

    test_cfg = Settings(
        vision_provider="mock",
        gemini_api_key="",
        vision_cache_dir=str(tmp_path / "vision_cache"),
    )
    monkeypatch.setattr(main, "vision_service", VisionService(test_cfg))
    # Auth is off unless a test turns it on, whatever the local .env says.
    monkeypatch.setattr(main.settings, "worker_api_token", "")
    yield
