"""FastAPI endpoint integration tests (health, inspect, retry-formula, cache hits)."""

import io
import pymupdf
from fastapi.testclient import TestClient
from PIL import Image
from pptx import Presentation
from pptx.util import Inches

from main import app

client = TestClient(app)


def _sample_pptx_bytes() -> bytes:
    prs = Presentation()
    s1 = prs.slides.add_slide(prs.slide_layouts[1])
    s1.shapes.title.text = "System Architecture"
    buf_img = io.BytesIO()
    Image.new("RGB", (300, 180), (40, 100, 180)).save(buf_img, format="PNG")
    buf_img.seek(0)
    s1.shapes.add_picture(buf_img, Inches(1), Inches(2), Inches(4), Inches(2.5))
    out = io.BytesIO()
    prs.save(out)
    return out.getvalue()


def _sample_pdf_bytes() -> bytes:
    doc = pymupdf.open()
    p = doc.new_page()
    p.insert_text((50, 80), "Calculus Note", fontsize=18)
    p.insert_htmlbox(
        pymupdf.Rect(50, 135, 450, 185),
        '<p style="font-size:14px;">L = &#x0DB1; 0 1 3x dx</p>',
    )
    data = doc.tobytes()
    doc.close()
    return data


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "healthy"
    assert body["vision_provider"] == "mock"


def test_inspect_pptx_and_cache_hit():
    raw = _sample_pptx_bytes()

    # First upload: 1 vision API call for missing_alt image
    resp1 = client.post(
        "/worker/inspect",
        data={"document_id": "doc-1", "file_type": "pptx"},
        files={"file": ("demo.pptx", raw, "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
    )
    assert resp1.status_code == 200
    b1 = resp1.json()
    assert b1["total_slides"] == 1
    assert b1["stats"]["vision_api_calls"] == 1
    assert b1["stats"]["vision_cache_hits"] == 0
    alt_issues = [i for i in b1["issues"] if i["issue_type"] == "missing_alt"]
    assert len(alt_issues) == 1
    assert "[Mock Draft]" in alt_issues[0]["draft_alt_text"]
    assert alt_issues[0]["crop_image_base64"].startswith("data:image/")

    # Second upload of identical file: should hit SHA-256 disk cache
    resp2 = client.post(
        "/worker/inspect",
        data={"document_id": "doc-2", "file_type": "pptx"},
        files={"file": ("demo.pptx", raw, "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
    )
    assert resp2.status_code == 200
    b2 = resp2.json()
    assert b2["stats"]["vision_api_calls"] == 0
    assert b2["stats"]["vision_cache_hits"] == 1


def test_inspect_pdf_with_mock_formula_draft():
    raw = _sample_pdf_bytes()
    resp = client.post(
        "/worker/inspect",
        data={"document_id": "pdf-1", "file_type": "pdf"},
        files={"file": ("calculus.pdf", raw, "application/pdf")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["stats"]["bitmap_formulas"] == 1
    f_issues = [i for i in body["issues"] if i["issue_type"] == "formula_bitmap"]
    assert len(f_issues) == 1
    assert f_issues[0]["draft_latex"]
    assert f_issues[0]["needs_manual_edit"] is False


def test_inspect_validation_errors():
    resp = client.post(
        "/worker/inspect",
        data={"document_id": "bad", "file_type": "docx"},
        files={"file": ("notes.docx", b"hello", "application/octet-stream")},
    )
    assert resp.status_code == 400

    resp_mismatch = client.post(
        "/worker/inspect",
        data={"document_id": "bad", "file_type": "pptx"},
        files={"file": ("notes.pdf", b"%PDF-1.4", "application/pdf")},
    )
    assert resp_mismatch.status_code == 400


def test_retry_formula_endpoint():
    resp = client.post(
        "/worker/retry-formula",
        json={
            "issue_id": "issue-123",
            "failed_latex": r"$$\frac{1}{2$$",
            "temml_error": "Expected '}', got 'EOF'",
            "context_text": "Slide 2",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["issue_id"] == "issue-123"
    assert body["corrected_latex"] == r"\frac{1}{2}"
    assert body["needs_manual_edit"] is False
