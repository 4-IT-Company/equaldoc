"""
Equadoc Worker Service
----------------------
FastAPI microservice for document inspection, OpenXML formula extraction,
PyMuPDF visual inspection, and multimodal vision drafting.
"""

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("equadoc-worker")

app = FastAPI(
    title="Equadoc Document Parser & Vision Worker",
    version="1.0.0",
    description="Inspects PPTX/PDF documents, extracts OMML/MathML, and drafts alt-text."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


class IssueDraft(BaseModel):
    slide_index: int
    element_id: str
    issue_type: str  # missing_title | missing_alt | formula_omml | formula_bitmap
    original_crop_url: Optional[str] = None
    draft_latex: Optional[str] = None
    draft_alt_text: Optional[str] = None
    confidence_score: float = 1.0


class InspectionResult(BaseModel):
    document_id: str
    file_type: str
    total_slides: int
    issues_detected: int
    issues: List[IssueDraft]


@app.get("/health", response_model=HealthResponse)
async def health_check():
    return {
        "status": "healthy",
        "service": "equadoc-worker",
        "version": "1.0.0"
    }


@app.post("/worker/inspect", response_model=InspectionResult)
async def inspect_document(
    document_id: str = Form(...),
    file_type: str = Form(...),
    file: UploadFile = File(...)
):
    """
    Core inspection endpoint:
    - If PPTX: Parses OpenXML for <m:oMath>, missing title placeholders, missing alt-text.
    - If PDF: Parses visual elements with PyMuPDF, detects formula regions, triggers Vision LLM.
    """
    logger.info(f"Received document {document_id} of type {file_type} ({file.filename})")
    
    # Placeholder response for initial architecture verification
    return {
        "document_id": document_id,
        "file_type": file_type,
        "total_slides": 0,
        "issues_detected": 0,
        "issues": []
    }


@app.post("/worker/extract-chart")
async def extract_chart(
    document_id: str = Form(...),
    slide_index: int = Form(...),
    chart_image: UploadFile = File(...)
):
    """
    [Final Day Build Feature P1-01]
    Extracts data points from static charts into accessible HTML semantic tables.
    """
    return {
        "document_id": document_id,
        "slide_index": slide_index,
        "caption": "Extracted Chart Data",
        "headers": ["Category", "Value"],
        "rows": []
    }
