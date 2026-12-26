"""
EqualDoc Worker Service
----------------------
FastAPI microservice for document inspection, OpenXML formula extraction,
PyMuPDF visual inspection, and selective Gemini vision drafting.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import logging
import os
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from parsers.pdf_parser import inspect_pdf
from parsers.pptx_parser import inspect_pptx
from schemas import (
    DraftImagesRequest,
    DraftImagesResponse,
    ExtractChartResponse,
    HealthResponse,
    InspectionResult,
    RetryFormulaRequest,
    RetryFormulaResponse,
    WalkthroughRequest,
    WalkthroughResponse,
)
from services.vision import VisionService, vision_error_code

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("equadoc-worker")

app = FastAPI(
    title="EqualDoc Document Parser & Vision Worker",
    version="1.0.0",
    description="Inspects PPTX/PDF documents, extracts OMML/MathML, and drafts alt-text.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

vision_service = VisionService(settings)

if not settings.auth_enabled:
    logger.warning(
        "WORKER_API_TOKEN is not set: /worker/* accepts unauthenticated requests. "
        "Set it on every public deployment."
    )


def require_worker_token(authorization: str | None = Header(default=None)) -> None:
    """Rejects /worker/* calls that lack the shared bearer token (when one is configured)."""
    expected = settings.worker_api_token.strip()
    if not expected:
        return
    scheme, _, supplied = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(
        supplied.strip().encode("utf-8"), expected.encode("utf-8")
    ):
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid worker token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


worker_auth = [Depends(require_worker_token)]


@app.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="healthy",
        service="equadoc-worker",
        version="1.0.0",
        vision_provider=vision_service.provider,
        vision_model=vision_service.model,
        auth_required=settings.auth_enabled,
    )


@app.get("/worker/auth-check", dependencies=worker_auth)
async def auth_check() -> dict:
    """Lets the web app confirm its token is accepted, without spending Vision quota."""
    return {"authorized": True}


@app.post("/worker/inspect", response_model=InspectionResult, dependencies=worker_auth)
async def inspect_document(
    document_id: str = Form(...),
    file_type: str = Form(...),
    file: UploadFile = File(...),
    vision: str = Form("full"),
) -> InspectionResult:
    """
    Core inspection endpoint:
    - PPTX: Deterministic OpenXML extraction (<m:oMath>, missing titles, missing alt-text)
      + selective Vision LLM ONLY for non-decorative images without alt-text.
    - PDF: PyMuPDF text/glyph inspection (detects U+0DB1 corruption & math blocks)
      + high-DPI crops + selective Vision LLM drafts.
    - vision="defer" returns right after parsing and marks what still needs a draft
      (region_meta.draft_pending); the client then calls /worker/draft-images in batches.
    """
    normalized_type = file_type.strip().lower().lstrip(".")
    if normalized_type not in ("pptx", "pdf"):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file_type '{file_type}'. Expected 'pptx' or 'pdf'.",
        )

    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower().lstrip(".")
    if ext and ext != normalized_type:
        raise HTTPException(
            status_code=400,
            detail=f"File extension '.{ext}' does not match declared file_type '{normalized_type}'.",
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(file_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds max limit of {settings.max_upload_mb} MB.",
        )

    logger.info(
        f"Inspecting doc={document_id} type={normalized_type} "
        f"filename={filename!r} bytes={len(file_bytes)} provider={vision_service.provider}"
    )

    try:
        # Parsing is CPU-bound (up to ~20 s for a 30-page deck): run it off the event loop
        # so /health and other requests keep answering meanwhile.
        parser = inspect_pptx if normalized_type == "pptx" else inspect_pdf
        result = await asyncio.to_thread(parser, file_bytes, document_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if vision == "defer":
        for group in vision_service.group_issues(result.issues).values():
            for issue in group:
                issue.region_meta["draft_pending"] = True
        return result

    api_calls, cache_hits = await vision_service.enrich_issues(result.issues)
    result.stats.vision_api_calls = api_calls
    result.stats.vision_cache_hits = cache_hits

    return result


@app.post("/worker/draft-images", response_model=DraftImagesResponse, dependencies=worker_auth)
async def draft_images(payload: DraftImagesRequest) -> DraftImagesResponse:
    """Draft a small batch of deferred pictures, stopping as soon as the quota refuses a call."""
    remaining, limit = await vision_service.draft_batch(payload.issues)
    for issue in payload.issues:
        issue.crop_image_base64 = None  # the client already has it
    return DraftImagesResponse(
        issues=payload.issues,
        remaining=remaining,
        retry_after_seconds=limit.retry_after if limit else None,
        daily_limit_reached=bool(limit and limit.daily),
    )


@app.post("/worker/retry-formula", response_model=RetryFormulaResponse, dependencies=worker_auth)
async def retry_formula(payload: RetryFormulaRequest) -> RetryFormulaResponse:
    """
    1x self-correction endpoint invoked by Next.js (/api/math/validate)
    when Temml syntax compilation fails on Attempt 1.
    """
    corrected, needs_manual, note = await vision_service.retry_formula_latex(
        failed_latex=payload.failed_latex,
        temml_error=payload.temml_error,
        crop_data_uri=payload.crop_image_base64,
        context_text=payload.context_text,
    )
    return RetryFormulaResponse(
        issue_id=payload.issue_id,
        corrected_latex=corrected,
        provider=vision_service.provider,
        needs_manual_edit=needs_manual,
        note=note,
    )


@app.post("/worker/draft-walkthrough", response_model=WalkthroughResponse, dependencies=worker_auth)
async def draft_walkthrough(payload: WalkthroughRequest) -> WalkthroughResponse:
    """Draft solution steps for one equation. Nothing is stored here."""
    try:
        steps = await vision_service.draft_walkthrough(payload.latex, payload.context_text)
    except Exception as exc:
        reason = vision_error_code(exc)
        logger.warning(f"Walkthrough draft failed: {reason}")
        raise HTTPException(status_code=502, detail=reason) from exc
    return WalkthroughResponse(steps=steps, provider=vision_service.provider)


@app.post("/worker/extract-chart", response_model=ExtractChartResponse, dependencies=worker_auth)
async def extract_chart(
    document_id: str = Form(...),
    slide_index: int = Form(...),
    chart_image: UploadFile = File(...),
    context_text: str = Form(""),
) -> ExtractChartResponse:
    """
    P1-01: reads a static chart image (PNG/JPEG/WebP) into a validated semantic
    table {caption, headers, rows} for <table class="equadoc-data-table">.
    Results are cached by SHA-256; drafts that fail validation come back with
    status "needs_manual_edit" so /review asks a human to check the numbers.
    """
    data = await chart_image.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded chart image is empty.")
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds max limit of {settings.max_upload_mb} MB.")
    mime = (chart_image.content_type or "").lower()
    if mime not in ("image/png", "image/jpeg", "image/webp"):
        sniff = data[:12]
        if sniff.startswith(b"\x89PNG"):
            mime = "image/png"
        elif sniff.startswith(b"\xff\xd8"):
            mime = "image/jpeg"
        elif sniff[:4] == b"RIFF" and sniff[8:12] == b"WEBP":
            mime = "image/webp"
        else:
            raise HTTPException(status_code=400, detail="chart_image must be PNG, JPEG or WebP.")

    sha = hashlib.sha256(data).hexdigest()
    data_uri = f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"
    try:
        table, hit = await vision_service.extract_chart_table(data_uri, sha, context_text)
    except Exception as exc:
        reason = vision_error_code(exc)
        logger.warning(f"extract-chart failed doc={document_id} slide={slide_index}: {reason}")
        raise HTTPException(status_code=502, detail=f"Chart extraction failed: {reason}") from exc

    return ExtractChartResponse(
        document_id=document_id,
        slide_index=slide_index,
        caption=table["caption"],
        headers=table["headers"],
        rows=table["rows"],
        status="needs_manual_edit" if table["needs_manual_edit"] else "ok",
        chart_type=table["chart_type"],
        confidence=table["confidence"],
        provider=vision_service.provider,
        note=table.get("note"),
        image_sha256=sha,
        cache_hit=hit,
    )
