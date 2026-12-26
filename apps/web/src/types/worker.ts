/**
 * TypeScript contracts aligned 1:1 with equadoc/apps/worker/schemas.py
 * (See docs/handoff/DEV_B_TO_DEV_A.md Section 4).
 */

import type { ChartTableData, IssueType, WcagRef } from "@/types/database";

export type WorkerExtractionOrigin =
  | "deterministic_omml"
  | "vision_llm_draft"
  | "heuristic_candidate";

export type BlockType =
  | "heading"
  | "paragraph"
  | "list"
  | "math_block"
  | "image"
  | "table"
  | "chart";

/** Per-element diagnostic class (worker >= feat/pdf-accuracy). */
export type DiagnosticStatus = "corrupted" | "needs_fix" | "clean";

export interface DiagnosticCounts {
  corrupted: number;
  needs_fix: number;
  clean: number;
}

/** P1-01 chart draft attached to chart_image issues as region_meta.chart_table. */
export interface ChartTableDraft {
  caption: string;
  chart_type: "bar" | "line" | "pie" | "scatter" | "other";
  headers: string[];
  rows: string[][];
  confidence: number;
  needs_manual_edit: boolean;
  note: string | null;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  vision_provider: string;
  vision_model: string;
  auth_required?: boolean;
}

export interface SlideBlock {
  element_id: string;
  block_type: BlockType;
  text: string | null;
  items: string[] | null;
  headers: string[] | null;
  rows: string[][] | null;
  alt_text: string | null;
  latex: string | null;
  inline_math_ids: string[];
  is_decorative: boolean;
  image_sha256: string | null;
  /** Set on paragraph and math blocks that are list items; absent on decks parsed before lists. */
  list_level?: number | null;
  list_ordered?: boolean;
  /** HTML ol type: "1", "a", "A", "i" or "I". */
  list_marker?: string | null;
  list_start?: number | null;
}

export interface SlideDocument {
  slide_index: number;
  has_semantic_title: boolean;
  title_text: string | null;
  title_candidate: string | null;
  blocks: SlideBlock[];
  speaker_notes: string | null;
  has_issues: boolean;
}

export interface IssueDraft {
  element_id: string;
  page_number: number;
  issue_type: IssueType;
  wcag_ref: WcagRef;
  extraction_origin: WorkerExtractionOrigin;
  region_meta: {
    shape_id?: string;
    paragraph_id?: string;
    is_inline?: boolean;
    display_mode?: "inline" | "block";
    complexity?: "simple_inline" | "expression";
    bbox_emu?: [number, number, number, number];
    bbox?: [number, number, number, number];
    px_size?: [number, number];
    original_descr?: string;
    corrupted_glyphs?: string[];
    raw_text_preview?: string;
    diagnostic_tier?: "corrupted" | "needs_fix";
    /** formula_bitmap: fraction/limit fragments merged into this one crop. */
    merged_blocks?: number;
    crop_padding_pt?: number;
    /** PDF figure located inside a full-page slide render. */
    source?: "figure_region_in_page_render";
    /** Vision classification of a missing_alt / chart_image figure. */
    figure_kind?:
      | "diagram"
      | "chart"
      | "photo"
      | "qr_code"
      | "formula"
      | "table"
      | "decorative"
      | "other";
    /** Vision long description for structured figures, one sentence per item. */
    long_description?: string[];
    /** chart_image: chart → data table draft (P1-01). */
    chart_table?: ChartTableDraft | ChartTableData | null;
    /** image_only_slide: Vision OCR of the page. */
    ocr_text?: string;
    ocr_text_blocks?: { type: "heading" | "paragraph" | "list_item" | "formula"; text: string }[];
    /** PPTX: a repeated decorative picture reported once for all slides it appears on. */
    occurrences?: number;
    other_slides?: number[];
    /** Set by vision=defer: the picture still needs /worker/draft-images. */
    draft_pending?: boolean;
    [key: string]: unknown;
  };
  image_sha256: string | null;
  suggested_decorative: boolean;
  quality_note: string | null;
  context_text: string | null;
  crop_image_base64: string | null;
  draft_latex: string | null;
  draft_alt_text: string | null;
  draft_heading: string | null;
  confidence_score: number;
  needs_manual_edit: boolean;
  /** PDF only: corrupted (broken text layer), needs_fix (missing semantics) or clean. */
  diagnostic_status?: DiagnosticStatus | null;
}

export interface DraftImagesResponse {
  issues: IssueDraft[];
  /** Element ids the AI quota left undrafted. */
  remaining: string[];
  retry_after_seconds: number | null;
  daily_limit_reached: boolean;
}

export interface InspectionStats {
  total_slides: number;
  slides_with_issues: number;
  missing_titles: number;
  total_images: number;
  missing_alt: number;
  decorative_images: number;
  suggested_decorative_images: number;
  unique_image_hashes: number;
  omml_formulas: number;
  bitmap_formulas: number;
  image_only_slides: number;
  charts_detected: number;
  vision_api_calls: number;
  vision_cache_hits: number;
  /** PDF only: per-element diagnostic totals behind readiness_score_initial. */
  diagnostics?: DiagnosticCounts | null;
}

export interface InspectionResult {
  document_id: string;
  file_type: "pptx" | "pdf";
  total_slides: number;
  readiness_score_initial: number;
  issues_detected: number;
  stats: InspectionStats;
  slides: SlideDocument[];
  issues: IssueDraft[];
}

export interface RetryFormulaRequest {
  issue_id?: string | null;
  crop_image_base64?: string | null;
  failed_latex: string;
  temml_error: string;
  context_text?: string | null;
}

export interface ExtractChartResponse {
  document_id: string;
  slide_index: number;
  caption: string;
  headers: string[];
  rows: string[][];
  status: "ok" | "needs_manual_edit" | "stub_p1_01";
  chart_type?: string;
  confidence?: number;
  provider?: string;
  note?: string | null;
  image_sha256?: string | null;
  cache_hit?: boolean;
}

export interface RetryFormulaResponse {
  issue_id: string | null;
  corrected_latex: string;
  provider: string;
  needs_manual_edit: boolean;
  note: string | null;
}
