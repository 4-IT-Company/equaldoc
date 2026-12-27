import asyncio
import json

import httpx
from fastapi.testclient import TestClient

from main import app
from config import Settings
from services.vision import VisionService, _escape_latex_backslashes


def test_mock_provider_drafts_no_steps():
    """Without a real model the endpoint returns nothing instead of inventing a solution."""
    res = TestClient(app).post("/worker/draft-walkthrough", json={"latex": "x = 1"})
    assert res.status_code == 200
    assert res.json() == {"steps": [], "provider": "mock"}


def test_single_backslash_latex_in_model_json_survives():
    """Real replies mix unescaped and escaped LaTeX; both must come out as the same commands."""
    reply = r'''{"latex": "\int_0^1 \frac{a}{b} \times x \,dx", "ok": "\\beta", "q": "say \"hi\""}'''
    parsed = json.loads(_escape_latex_backslashes(reply))
    assert parsed == {"latex": r"\int_0^1 \frac{a}{b} \times x \,dx", "ok": r"\beta", "q": 'say "hi"'}


def test_scanned_page_reply_with_single_backslashes_is_not_lost(monkeypatch, tmp_path):
    r"""A real scanned-page reply had `\int`, which is invalid JSON, and the whole draft was dropped."""
    reply = r'{"text_blocks": [{"type": "formula", "text": "\int_0^1 \frac{a}{b}"}]}'
    body = {"candidates": [{"content": {"parts": [{"text": reply}]}}]}

    async def post(self, url, **_):
        return httpx.Response(200, json=body, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    service = VisionService(Settings(vision_provider="gemini", gemini_api_key="test", vision_cache_dir=str(tmp_path)))
    result, _ = asyncio.run(service.draft_page_ocr("data:image/png;base64,AA==", None, "page"))
    assert result["text_blocks"][0]["text"] == r"\int_0^1 \frac{a}{b}"
