"""
Pydantic v2 contracts aligned with EqualDoc SSOT (EqualDoc.md Section 10) and FLOW.md.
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

# Per-element diagnostic class.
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
    auth_required: bool = False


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
    # Set on paragraph and math blocks that are list items (additive: older clients ignore them).
    list_level: Optional[int] = None
    list_ordered: bool = False
    list_marker: Optional[str] = None  # HTML ol type: "1", "a", "A", "i", "I"
    list_start: Optional[int] = None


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


def readiness_from_stats(stats: InspectionStats, total_slides: int) -> float:
    """The one readiness definition, shared with the web app (server-db.ts).

    Checks are every formula, every image and every slide title. Before review no formula is
    verified, an image passes when it has alt text (or is decorative) and a slide passes when
    it has a title. The web recomputes the same ratio as a reviewer verifies items, so the
    score shown after upload equals this one.
    """
    equations = stats.omml_formulas + stats.bitmap_formulas
    total = equations + stats.total_images + total_slides
    if total <= 0:
        return 100.0
    passed = max(0, stats.total_images - stats.missing_alt) + max(0, total_slides - stats.missing_titles)
    return round(passed / total * 100.0, 1)


FORMULA_ISSUES = {"formula_bitmap", "formula_omml"}


def assign_checks(issues: List[IssueDraft]) -> None:
    """Records on each issue how many readiness checks verifying it settles.

    region_meta["checks"] = {"equations": e, "images": i, "titles": t}. Summed over all issues,
    these equal the failing checks in readiness_from_stats, so verifying every issue brings the
    web's score to 100. A grouped decorative image settles every page it repeats on; a scanned
    PDF page settles its pictures and its title. Chart and PPTX image-only issues settle nothing
    new (their images and titles have their own issues). Issues that set checks keep them.
    """
    for issue in issues:
        meta = issue.region_meta
        if isinstance(meta.get("checks"), dict):
            continue
        checks = {"equations": 0, "images": 0, "titles": 0}
        if issue.issue_type in FORMULA_ISSUES:
            checks["equations"] = 1
        elif issue.issue_type == "missing_title":
            checks["titles"] = 1
        elif issue.issue_type == "missing_alt":
            checks["images"] = int(meta.get("occurrences", 1) or 1)
        meta["checks"] = checks


def check_totals(stats: InspectionStats, total_slides: int) -> Dict[str, int]:
    """Every readiness check in the document, by kind (the denominator of readiness_from_stats)."""
    return {
        "equations": stats.omml_formulas + stats.bitmap_formulas,
        "images": stats.total_images,
        "titles": total_slides,
    }


class InspectionResult(BaseModel):
    document_id: str
    file_type: Literal["pptx", "pdf"]
    total_slides: int
    readiness_score_initial: float
    issues_detected: int
    stats: InspectionStats
    slides: List[SlideDocument] = Field(default_factory=list)
    issues: List[IssueDraft] = Field(default_factory=list)


class DraftImagesRequest(BaseModel):
    issues: List[IssueDraft] = Field(min_length=1, max_length=8)


class DraftImagesResponse(BaseModel):
    issues: List[IssueDraft]
    # Element ids the quota left undrafted: send them again after retry_after_seconds.
    remaining: List[str] = Field(default_factory=list)
    retry_after_seconds: Optional[float] = None
    daily_limit_reached: bool = False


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


class WalkthroughRequest(BaseModel):
    latex: str = Field(min_length=1, max_length=2000)
    context_text: Optional[str] = Field(default=None, max_length=1500)


class WalkthroughResponse(BaseModel):
    steps: List[Dict[str, str]]
    provider: str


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
