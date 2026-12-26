"""Deferred drafting: parse first, draft pictures in client-paced batches, never hang on the quota."""

import asyncio
import io

import httpx
from fastapi.testclient import TestClient
from PIL import Image
from pptx import Presentation

import main
from config import Settings
from schemas import IssueDraft
from services.vision import VisionService

client = TestClient(main.app)


def _issue(n: int) -> IssueDraft:
    return IssueDraft(
        element_id=f"s1-pic-{n}", page_number=1, issue_type="missing_alt", wcag_ref="1.1.1",
        extraction_origin="vision_llm_draft", image_sha256=f"sha{n}",
        crop_image_base64="data:image/png;base64,AAAA",
    )


def _gemini_service(tmp_path, monkeypatch, responder, **cfg):
    svc = VisionService(Settings(
        vision_provider="gemini", gemini_api_key="k", vision_cache_dir=str(tmp_path / "c"), **cfg,
    ))
    calls = []

    async def post(self, url, **kwargs):
        calls.append(url)
        return await responder(httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    return svc, calls


def test_defer_marks_pictures_and_skips_vision():
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[5])
    png = io.BytesIO()
    Image.new("RGB", (200, 120), (10, 90, 160)).save(png, format="PNG")
    png.seek(0)
    slide.shapes.add_picture(png, 1000000, 2000000, 3000000, 2000000)
    deck = io.BytesIO()
    prs.save(deck)
    r = client.post(
        "/worker/inspect",
        data={"document_id": "d", "file_type": "pptx", "vision": "defer"},
        files={"file": ("a.pptx", deck.getvalue(), "application/octet-stream")},
    )
    pics = [i for i in r.json()["issues"] if i["issue_type"] == "missing_alt"]
    assert pics and all(i["region_meta"]["draft_pending"] for i in pics)
    assert all(i["draft_alt_text"] is None for i in pics)

    drafted = client.post("/worker/draft-images", json={"issues": pics}).json()
    assert drafted["remaining"] == []
    assert drafted["issues"][0]["draft_alt_text"]
    assert drafted["issues"][0]["crop_image_base64"] is None


def test_batch_stops_on_quota_without_retrying(tmp_path, monkeypatch):
    async def refuse(request):
        return httpx.Response(429, request=request, json={"error": {"details": [{"retryDelay": "23s"}]}})

    svc, calls = _gemini_service(tmp_path, monkeypatch, refuse)
    issues = [_issue(1), _issue(2)]
    left, limit = asyncio.run(svc.draft_batch(issues))
    assert sorted(left) == ["s1-pic-1", "s1-pic-2"]
    assert (limit.retry_after, limit.daily) == (23.0, False)
    assert len(calls) == 2  # one try each: no retries, no fallback model
    assert all(i.quality_note is None for i in issues)


def test_batch_reports_daily_quota(tmp_path, monkeypatch):
    async def refuse(request):
        details = [{"violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel"}]}]
        return httpx.Response(429, request=request, json={"error": {"details": details}})

    svc, _ = _gemini_service(tmp_path, monkeypatch, refuse)
    _, limit = asyncio.run(svc.draft_batch([_issue(1)]))
    assert limit.daily is True


def test_full_inspection_never_exceeds_its_vision_budget(tmp_path, monkeypatch):
    async def hang(request):
        await asyncio.sleep(30)

    svc, _ = _gemini_service(tmp_path, monkeypatch, hang, vision_budget_seconds=0.2)
    issue = _issue(1)
    asyncio.run(asyncio.wait_for(svc.enrich_issues([issue]), timeout=5))
    assert issue.quality_note == "vision_error:time_limit"
    assert issue.needs_manual_edit is True
