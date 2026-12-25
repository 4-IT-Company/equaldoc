/**
 * EqualDoc Relational Data Model Types
 * Synced 1:1 with SSOT (docs/ssot/EqualDoc.md — Section 10 & ADR-005).
 * Privacy rule (UU PDP No. 27/2022): ZERO disability/medical status fields stored.
 */

export type WorkspaceMode = "classroom_official" | "private_accommodation";

export type CourseRole = "lecturer" | "assistant" | "volunteer" | "student";

export type DocumentFileType = "pptx" | "pdf";

export type SourceRightsAttestation =
  | "author_authorized"
  | "private_accommodation"
  | "synthetic_open";

export type DocumentStatus = "analyzing" | "reviewing" | "published";

export type IssueType =
  | "missing_alt"
  | "formula_omml"
  | "formula_bitmap"
  | "missing_title"
  | "image_only_slide"
  | "chart_image";

export type WcagRef = "1.1.1" | "1.3.1" | "2.4.2" | "2.4.6";

export type IssueStatus =
  | "pending_review"
  | "verified"
  | "flagged_by_student";

export type FixFormat =
  | "mathml_tex"
  | "alt_text"
  | "heading_text"
  | "semantic_table_html";

export type ExtractionOrigin =
  | "deterministic_omml"
  | "vision_llm_draft"
  | "heuristic_candidate"
  | "manual_author";

export type ReaderReportCategory =
  | "unclear_alt"
  | "math_readout_issue"
  | "broken_order";

export type ReaderReportStatus = "open" | "resolved";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
}

export interface Course {
  id: string;
  course_code: string;
  course_name: string;
  workspace_mode: WorkspaceMode;
  created_by: string;
  invite_code_hash: string;
}

export interface CourseMember {
  course_id: string;
  user_id: string;
  role: CourseRole;
  joined_at: string;
}

export interface DocumentRecord {
  id: string;
  course_id: string;
  uploaded_by: string;
  file_name: string;
  file_type: DocumentFileType;
  source_rights_attestation: SourceRightsAttestation;
  storage_path: string;
  slide_or_page_count: number;
  readiness_score: number;
  status: DocumentStatus;
}

export interface ChartTableData {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface RegionMeta {
  shape_id?: string;
  bbox?: [number, number, number, number];
  crop_url?: string;
  image_sha256?: string;
  corrupted_glyphs?: string[];
  raw_text_preview?: string | null;
  diagnostic_tier?: "corrupted" | "needs_fix" | null;
  chart_table?: ChartTableData | null;
}

export interface IssueRecord {
  id: string;
  document_id: string;
  page_number: number;
  issue_type: IssueType;
  wcag_ref: WcagRef;
  region_meta: RegionMeta;
  status: IssueStatus;
}

export interface FixRecord {
  id: string;
  issue_id: string;
  fix_format: FixFormat;
  extraction_origin: ExtractionOrigin;
  draft_latex_or_text: string;
  validated_mathml_or_html: string;
  temml_compile_passed: boolean;
  verified_by: string | null;
  verified_at: string | null;
}

export interface AccessibleOutput {
  id: string;
  document_id: string;
  version_number: number;
  html_bundle_path: string;
  published_at: string;
}

export interface ReaderReport {
  id: string;
  output_id: string;
  issue_id: string;
  reported_by: string;
  category: ReaderReportCategory;
  note: string;
  status: ReaderReportStatus;
}

/** Combined view item used inside the Side-by-Side Review Workspace */
export interface ReviewQueueItem {
  issue: IssueRecord;
  fix: FixRecord | null;
}

/** Equation issue types that strictly prohibit bulk approval (ADR-004) */
export const FORMULA_ISSUE_TYPES: readonly IssueType[] = [
  "formula_omml",
  "formula_bitmap",
] as const;

export function isFormulaIssue(issueType: IssueType): boolean {
  return FORMULA_ISSUE_TYPES.includes(issueType);
}
