"""
Pydantic v2 contracts aligned with Equadoc SSOT (Equadoc.md Section 10) and FLOW.md.
"""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

IssueType = Literal[
    "missing_alt",
    "formula_omml",
    "formula_bitmap",
    "missing_title",
    "image_only_slide",
    "chart_image",
]

ExtractionOrigin = Literal[
    "deterministic_omml",
    "vision_llm_draft",
    "heuristic_candidate",
]

WcagRef = Literal["1.1.1", "1.3.1", "2.4.2", "2.4.6"]

# FINAL_READINESS Section B: per-element diagnostic class.
DiagnosticStatus = Literal["corrupted", "needs_fix", "clean"]

BlockType = Literal[
    "heading",
    "paragraph",
    "list",
    "math_block",
    "image",
    "table",
    "chart",
]


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    vision_provider: str
    vision_model: str


class SlideBlock(BaseModel):
    element_id: str
    block_type: BlockType
    text: Optional[str] = None
    items: Optional[List[str]] = None
    headers: Optional[List[str]] = None
    rows: Optional[List[List[str]]] = None
    alt_text: Optional[str] = None
    latex: Optional[str] = None
    inline_math_ids: List[str] = Field(default_factory=list)
    is_decorative: bool = False
    image_sha256: Optional[str] = None


class SlideDocument(BaseModel):
    slide_index: int
    has_semantic_title: bool
    title_text: Optional[str] = None
    title_candidate: Optional[str] = None
    blocks: List[SlideBlock] = Field(default_factory=list)
    speaker_notes: Optional[str] = None
    has_issues: bool = False


class IssueDraft(BaseModel):
    element_id: str
    page_number: int
    issue_type: IssueType
    wcag_ref: WcagRef
    extraction_origin: ExtractionOrigin
    region_meta: Dict[str, Any] = Field(default_factory=dict)
    image_sha256: Optional[str] = None
    suggested_decorative: bool = False
    quality_note: Optional[str] = None
    context_text: Optional[str] = None
    crop_image_base64: Optional[str] = None
    draft_latex: Optional[str] = None
    draft_alt_text: Optional[str] = None
    draft_heading: Optional[str] = None
    confidence_score: float = 1.0
    needs_manual_edit: bool = False
    diagnostic_status: Optional[DiagnosticStatus] = None


class DiagnosticCounts(BaseModel):
    corrupted: int = 0
    needs_fix: int = 0
    clean: int = 0


class InspectionStats(BaseModel):
    total_slides: int = 0
    slides_with_issues: int = 0
    missing_titles: int = 0
    total_images: int = 0
    missing_alt: int = 0
    decorative_images: int = 0
    suggested_decorative_images: int = 0
    unique_image_hashes: int = 0
    omml_formulas: int = 0
    bitmap_formulas: int = 0
    image_only_slides: int = 0
    charts_detected: int = 0
    vision_api_calls: int = 0
    vision_cache_hits: int = 0
    diagnostics: Optional[DiagnosticCounts] = None


class InspectionResult(BaseModel):
    document_id: str
    file_type: Literal["pptx", "pdf"]
    total_slides: int
    readiness_score_initial: float
    issues_detected: int
    stats: InspectionStats
    slides: List[SlideDocument] = Field(default_factory=list)
    issues: List[IssueDraft] = Field(default_factory=list)


class RetryFormulaRequest(BaseModel):
    issue_id: Optional[str] = None
    crop_image_base64: Optional[str] = None
    failed_latex: str
    temml_error: str
    context_text: Optional[str] = None


class RetryFormulaResponse(BaseModel):
    issue_id: Optional[str] = None
    corrected_latex: str
    provider: str
    needs_manual_edit: bool = False
    note: Optional[str] = None


class ExtractChartResponse(BaseModel):
    document_id: str
    slide_index: int
    caption: str
    headers: List[str]
    rows: List[List[str]]
    status: Literal["ok", "needs_manual_edit"] = "ok"
    chart_type: str = "other"
    confidence: float = 0.0
    provider: str = "mock"
    note: Optional[str] = None
    image_sha256: Optional[str] = None
    cache_hit: bool = False
