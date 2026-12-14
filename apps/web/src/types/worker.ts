/**
 * TypeScript contracts aligned 1:1 with equadoc/apps/worker/schemas.py
 * (See equadoc/docs/handoff/DEV_B_TO_DEV_A.md Section 4).
 */

import type { IssueType, WcagRef } from "@/types/database";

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

/** FINAL_READINESS Section B per-element diagnostic class (worker >= feat/pdf-accuracy). */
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
  status: "ok" | "needs_manual_edit";
  chart_type: string;
  confidence: number;
  provider: string;
  note: string | null;
  image_sha256: string | null;
  cache_hit: boolean;
}

export interface RetryFormulaResponse {
  issue_id: string | null;
  corrected_latex: string;
  provider: string;
  needs_manual_edit: boolean;
  note: string | null;
}
