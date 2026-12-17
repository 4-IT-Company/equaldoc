"""Gemini request payload (thinking level) and usageMetadata accounting, with HTTP mocked."""

import asyncio
import json

import httpx

from config import Settings
from services.vision import VisionService


def _service(tmp_path, monkeypatch, level, captured, fail_models=(), fallback="", fail_status=503):
    cfg = Settings(
        vision_provider="gemini",
        gemini_api_key="k",
        vision_model="gemini-3.8-flash",
        vision_thinking_level=level,
        vision_fallback_model=fallback,
        vision_fallback_thinking_level="low",
        vision_cache_dir=str(tmp_path / "c"),
    )

    def handler(request: httpx.Request) -> httpx.Response:
        model = request.url.path.split("/models/")[1].split(":")[0]
        captured.append({"model": model, **json.loads(request.content)})
        if model in fail_models:
            return httpx.Response(fail_status, headers={"retry-after": "0"}, json={"error": {}})
        return httpx.Response(200, json={
            "candidates": [{"content": {"parts": [{"text": '{"corrected_latex": "x^2", "confidence": 0.9}'}]}}],
            "usageMetadata": {"promptTokenCount": 300, "candidatesTokenCount": 20, "thoughtsTokenCount": 150},
        })

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        httpx, "AsyncClient",
        lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw),
    )
    return VisionService(cfg)


def test_thinking_level_sent_and_usage_recorded(tmp_path, monkeypatch):
    sent = []
    svc = _service(tmp_path, monkeypatch, "low", sent)
    asyncio.run(svc.retry_formula_latex("x^", "err", None, ""))
    asyncio.run(svc.retry_formula_latex("y^", "err", None, ""))
    assert sent[0]["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "low"}
    assert svc.usage["retry_formula"] == {"calls": 2, "input": 600, "output": 40, "thoughts": 300}


def test_no_thinking_config_when_level_empty(tmp_path, monkeypatch):
    sent = []
    svc = _service(tmp_path, monkeypatch, "", sent)
    asyncio.run(svc.retry_formula_latex("x^", "err", None, ""))
    assert "thinkingConfig" not in sent[0]["generationConfig"]


def test_falls_back_to_second_model_when_primary_overloaded(tmp_path, monkeypatch):
    sent = []
    svc = _service(tmp_path, monkeypatch, "", sent, fail_models={"gemini-3.8-flash"}, fallback="gemini-3.5-flash-lite")
    fixed, _, _ = asyncio.run(svc.retry_formula_latex("x^", "err", None, ""))
    assert fixed == "x^2"
    assert [s["model"] for s in sent] == ["gemini-3.8-flash"] * 3 + ["gemini-3.5-flash-lite"]
    assert "thinkingConfig" not in sent[0]["generationConfig"]
    assert sent[-1]["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "low"}
    assert svc.usage["retry_formula"]["calls"] == 1


def test_no_fallback_on_client_error(tmp_path, monkeypatch):
    sent = []
    svc = _service(tmp_path, monkeypatch, "", sent, fail_models={"gemini-3.8-flash"},
                   fallback="gemini-3.5-flash-lite", fail_status=400)
    asyncio.run(svc.retry_formula_latex("x^", "err", None, ""))
    assert [s["model"] for s in sent] == ["gemini-3.8-flash"]
