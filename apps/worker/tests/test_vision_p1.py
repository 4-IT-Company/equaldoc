"""P1-01 chart-to-table validation, /worker/extract-chart, and image-only page OCR (mock mode)."""

import io

import pymupdf
from fastapi.testclient import TestClient
from PIL import Image

from main import app
from services.vision import normalize_chart_table

client = TestClient(app)


def _png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (320, 200), (30, 90, 180)).save(buf, format="PNG")
    return buf.getvalue()


def test_normalize_chart_table_pads_and_flags():
    out = normalize_chart_table(
        {
            "caption": "  CAPEX per year (Rp T) ",
            "chart_type": "Bar",
            "headers": ["Year", "Energy", ""],
            "rows": [["2027", "24", "3"], ["2028", "44"], [], ["2029", "48", "5", "extra"]],
            "confidence": 0.9,
        }
    )
    assert out["caption"] == "CAPEX per year (Rp T)"
    assert out["chart_type"] == "bar"
    assert out["headers"] == ["Year", "Energy", "Column 3"]
    assert out["rows"] == [["2027", "24", "3"], ["2028", "44", ""], ["2029", "48", "5"]]
    assert "ragged_rows_fixed" in out["note"]
    # The padded 2028 row has an empty cell, so a person must fill it in.
    assert "empty_cells" in out["note"]
    assert out["needs_manual_edit"] is True

    clean = normalize_chart_table(
        {"caption": "IRR", "chart_type": "bar", "headers": ["Indicator", "Percent"],
         "rows": [["IRR SPV", "2,02%"], ["IRR economy", "7,25%"]], "confidence": 0.9}
    )
    assert clean["needs_manual_edit"] is False and clean["note"] is None
    est = normalize_chart_table({"headers": ["Year", "Total"], "rows": [["2029", "~52"]], "confidence": 0.9})
    assert est["needs_manual_edit"] is True and "estimated_values" in est["note"]


def test_normalize_chart_table_rejects_non_numeric_and_low_confidence():
    out = normalize_chart_table(
        {"headers": ["Item", "Value"], "rows": [["A", "high"], ["B", "low"]], "confidence": 0.95}
    )
    assert out["needs_manual_edit"] is True
    assert "values_not_numeric" in out["note"]
    low = normalize_chart_table({"headers": ["Y", "V"], "rows": [["2030", "1.234,5"]], "confidence": 0.2})
    assert low["needs_manual_edit"] is True
    assert low["rows"] == [["2030", "1.234,5"]]


def test_extract_chart_endpoint_mock_and_cache():
    files = {"chart_image": ("chart.png", _png_bytes(), "image/png")}
    data = {"document_id": "doc-1", "slide_index": "4", "context_text": "CAPEX"}
    r1 = client.post("/worker/extract-chart", data=data, files=files)
    assert r1.status_code == 200, r1.text
    b1 = r1.json()
    assert b1["status"] == "ok"
    assert b1["headers"] == ["Category", "Value"]
    assert len(b1["rows"]) == 3
    assert b1["provider"] == "mock"
    assert b1["cache_hit"] is False

    r2 = client.post("/worker/extract-chart", data=data, files={"chart_image": ("chart.png", _png_bytes(), "image/png")})
    assert r2.json()["cache_hit"] is True


def test_extract_chart_rejects_non_image():
    r = client.post(
        "/worker/extract-chart",
        data={"document_id": "d", "slide_index": "1"},
        files={"chart_image": ("x.txt", b"hello world!", "text/plain")},
    )
    assert r.status_code == 400


def test_image_only_page_gets_ocr_draft():
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    buf = io.BytesIO()
    Image.new("RGB", (600, 760), (220, 220, 220)).save(buf, format="PNG")
    p.insert_image(pymupdf.Rect(20, 20, 592, 772), stream=buf.getvalue())
    pdf = doc.tobytes()
    doc.close()

    r = client.post(
        "/worker/inspect",
        data={"document_id": "scan-1", "file_type": "pdf"},
        files={"file": ("scan.pdf", pdf, "application/pdf")},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    scan = [i for i in body["issues"] if i["issue_type"] == "image_only_slide"]
    assert len(scan) == 1
    assert scan[0]["diagnostic_status"] == "corrupted"
    assert scan[0]["region_meta"]["ocr_text"]
    assert scan[0]["draft_alt_text"]
    assert scan[0]["needs_manual_edit"] is True
    assert body["stats"]["diagnostics"]["corrupted"] == 1


def test_vision_decorative_figure_becomes_suggested_decorative(monkeypatch):
    """When Vision classifies a picture as an ornament, the issue suggests 'decorative' with no alt draft."""
    import asyncio

    import main
    from schemas import IssueDraft

    svc = main.vision_service

    async def fake_alt(crop, sha, ctx):
        return {"alt_text": "", "long_description": [], "figure_kind": "decorative",
                "is_formula_image": False, "latex": None, "confidence": 0.9}, False

    monkeypatch.setattr(svc, "draft_alt_text", fake_alt)
    issue = IssueDraft(
        element_id="s3-pic-1", page_number=3, issue_type="missing_alt", wcag_ref="1.1.1",
        extraction_origin="vision_llm_draft", region_meta={}, image_sha256="abc",
        crop_image_base64="data:image/png;base64,AAAA",
    )
    calls, hits = asyncio.run(svc.enrich_issues([issue]))
    assert (calls, hits) == (1, 0)
    assert issue.suggested_decorative is True
    assert issue.draft_alt_text is None
    assert issue.region_meta["figure_kind"] == "decorative"
    assert "vision_ornament" in (issue.quality_note or "")


def test_vision_errors_never_carry_the_api_key(monkeypatch):
    """A Gemini HTTP error quotes its URL; the issue note must hold a short code, never the key."""
    import asyncio

    import httpx

    import main
    from schemas import IssueDraft

    svc = main.vision_service
    req = httpx.Request("POST", "https://generativelanguage.googleapis.com/v1beta/models/m:generateContent?key=SECRET123")
    err = httpx.HTTPStatusError("429 Too Many Requests for url " + str(req.url), request=req,
                                response=httpx.Response(429, request=req))

    async def failing(*_a, **_k):
        raise err

    monkeypatch.setattr(svc, "draft_alt_text", failing)
    issue = IssueDraft(
        element_id="p1-pic-1", page_number=1, issue_type="missing_alt", wcag_ref="1.1.1",
        extraction_origin="vision_llm_draft", region_meta={}, image_sha256="h",
        crop_image_base64="data:image/png;base64,AAAA",
    )
    asyncio.run(svc.enrich_issues([issue]))
    assert issue.quality_note == "vision_error:quota_exceeded"
    assert "SECRET" not in (issue.quality_note or "")


def test_unknown_figure_kind_becomes_other(monkeypatch):
    import asyncio

    import main
    from schemas import IssueDraft

    svc = main.vision_service

    async def fake_alt(*_a, **_k):
        return {"alt_text": "Alur proses", "long_description": [], "figure_kind": "Bagan Alir",
                "is_formula_image": False, "latex": None, "confidence": 0.8}, False

    monkeypatch.setattr(svc, "draft_alt_text", fake_alt)
    issue = IssueDraft(
        element_id="p1-pic-1", page_number=1, issue_type="missing_alt", wcag_ref="1.1.1",
        extraction_origin="vision_llm_draft", region_meta={}, image_sha256="k",
        crop_image_base64="data:image/png;base64,AAAA",
    )
    asyncio.run(svc.enrich_issues([issue]))
    assert issue.region_meta["figure_kind"] == "other"


def test_chart_without_headers_needs_manual_edit():
    out = normalize_chart_table({"headers": [], "rows": [["2024", "10"], ["2025", "12"]], "confidence": 0.9})
    assert "missing_headers" in (out["note"] or "")
    assert out["needs_manual_edit"] is True


def test_enrich_issues_short_circuits_after_repeated_quota_errors(monkeypatch):
    """After 2 quota errors in one deck, remaining gaps fail-fast instead of timing out."""
    import asyncio
    import httpx
    import main
    from schemas import IssueDraft
    from services.vision import VisionService

    cfg = main.settings.model_copy(update={"vision_provider": "gemini", "gemini_api_key": "test-key", "vision_max_concurrency": 1})
    svc = VisionService(cfg)
    calls = 0

    req = httpx.Request("POST", "https://generativelanguage.googleapis.com/v1beta/models/m:generateContent")
    err = httpx.HTTPStatusError("429 Too Many Requests", request=req, response=httpx.Response(429, request=req))

    async def always_429(*_a, **_k):
        nonlocal calls
        calls += 1
        raise err

    monkeypatch.setattr(svc, "draft_alt_text", always_429)
    issues = [
        IssueDraft(
            element_id=f"p{i}-pic-1", page_number=i, issue_type="missing_alt", wcag_ref="1.1.1",
            extraction_origin="vision_llm_draft", region_meta={}, image_sha256=f"sha-{i}",
            crop_image_base64="data:image/png;base64,AAAA",
        )
        for i in range(1, 6)
    ]
    asyncio.run(svc.enrich_issues(issues))
    assert calls == 2
    assert all(i.quality_note == "vision_error:quota_exceeded" for i in issues)
