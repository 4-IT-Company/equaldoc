import { normalizeWalkthrough } from "@/lib/walkthrough";
import { computeReadiness, parseChecks } from "@/lib/readiness";
import { cleanMathCaption } from "@/lib/inline-math";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_ACCOUNTS } from "@/lib/demo-auth";
import {
  canChangeWorkspaceMode,
  canCreateWorkspace,
  canDeleteDocument,
  DELETE_DENIED_MESSAGE,
  canManageCourseMembers,
  canPublishDocument,
  canReadAndFlag,
  canResolveFlags,
  canReviewAndEdit,
} from "@/lib/rbac";
import {
  getRolePermissionSummary,
  type CourseCardItem,
  type CourseDocumentItem,
  type CourseFlagItem,
  type CourseMemberItem,
  type DocumentInspectionItem,
} from "@/lib/mock-data";
import type {
  ServerWorkspaceDb,
  ServerWorkspaceMutation,
} from "@/lib/server-db";
import {
  EQUADOC_STORAGE_BUCKET,
  createSupabaseAdminClient,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildAccessibleHtmlBundle } from "@/lib/html-bundle";
import { sanitizeQualityNote } from "@/lib/quality-notes";
import {
  buildSemanticTableHtml,
  normalizeChartTable,
} from "@/lib/semantic-html";
import { compileLatexToMathML } from "@/lib/temml";
import {
  isFormulaIssue,
  type CourseRole,
  type DocumentFileType,
  type DocumentStatus,
  type ExtractionOrigin,
  type FixFormat,
  type IssueStatus,
  type IssueType,
  type ReaderReportCategory,
  type ReaderReportStatus,
  type WcagRef,
  type WorkspaceMode,
} from "@/types/database";
import type { SlideDocument } from "@/types/worker";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function normalizeUuidOrNew(value: string | null | undefined): string {
  return isValidUuid(value) ? value!.trim() : randomUUID();
}

function normalizeWcagRef(value: string): WcagRef {
  if (value === "1.1.1" || value === "1.3.1" || value === "2.4.2" || value === "2.4.6") {
    return value;
  }
  return "1.3.1";
}

function normalizeFixFormat(issueType: IssueType): FixFormat {
  if (isFormulaIssue(issueType)) return "mathml_tex";
  if (issueType === "missing_title") return "heading_text";
  if (issueType === "chart_image") return "semantic_table_html";
  return "alt_text";
}

function normalizeExtractionOrigin(origin: string): ExtractionOrigin {
  if (
    origin === "deterministic_omml" ||
    origin === "vision_llm_draft" ||
    origin === "heuristic_candidate" ||
    origin === "manual_author"
  ) {
    return origin;
  }
  return "heuristic_candidate";
}

function deriveInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Ir\.)\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EQ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Just now";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function inferPreviewKind(courseCode: string, department: string) {
  const c = `${courseCode} ${department}`.toLowerCase();
  if (c.includes("ma") || c.includes("math") || c.includes("calc")) {
    return "calculus" as const;
  }
  if (c.includes("cryp") || c.includes("if31")) return "crypto" as const;
  if (c.includes("iot") || c.includes("el")) return "iot" as const;
  return "smartcity" as const;
}

interface CourseRow {
  id: string;
  course_code: string;
  course_name: string;
  department: string;
  workspace_mode: WorkspaceMode;
  created_by: string | null;
  invite_code_hash: string;
  created_at: string;
}

interface CourseMemberRow {
  course_id: string;
  user_id: string;
  role: CourseRole;
  joined_at: string;
  users?:
    | { id: string; email: string; full_name: string }
    | { id: string; email: string; full_name: string }[]
    | null;
}

interface DocumentRow {
  id: string;
  course_id: string;
  uploaded_by: string | null;
  week_label: string;
  title: string;
  file_name: string;
  file_type: DocumentFileType;
  source_rights_attestation: string;
  storage_path: string;
  slide_or_page_count: number;
  readiness_score: number;
  status: DocumentStatus;
  slides_json: SlideDocument[] | null;
  created_at: string;
  updated_at: string;
}

interface FixRow {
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

interface IssueRow {
  id: string;
  document_id: string;
  page_number: number;
  issue_type: IssueType;
  wcag_ref: WcagRef;
  region_meta: Record<string, unknown> | null;
  status: IssueStatus;
  fixes?: FixRow | FixRow[] | null;
}

interface ReaderReportRow {
  id: string;
  output_id: string | null;
  issue_id: string;
  reported_by: string | null;
  category: ReaderReportCategory;
  note: string;
  status: ReaderReportStatus;
  created_at: string;
  users?:
    | { full_name: string }
    | { full_name: string }[]
    | null;
}

interface AccessibleOutputVersionRow {
  document_id: string;
  version_number: number;
  html_bundle_path: string;
}

async function getUserSupabaseClient(
  client?: SupabaseClient
): Promise<SupabaseClient> {
  return client ?? createSupabaseServerClient();
}

function buildPublishedVersionMap(
  rows: readonly AccessibleOutputVersionRow[] | null | undefined
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows ?? []) {
    if (!row.html_bundle_path || !row.document_id) continue;
    const prev = map.get(row.document_id) ?? 0;
    if (row.version_number > prev) {
      map.set(row.document_id, row.version_number);
    }
  }
  return map;
}

/** Drops the embedded join column used only for filtering, so rows keep their table shape. */
function stripJoin<T>(rows: unknown[] | null | undefined, key: string): T[] {
  return (rows ?? []).map((row) => {
    const copy = { ...(row as Record<string, unknown>) };
    delete copy[key];
    return copy as T;
  });
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

async function createSignedUrlMap(
  storagePaths: string[],
  supabase: SupabaseClient
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(
    new Set(storagePaths.filter((p) => typeof p === "string" && p.length > 0))
  );
  const map = new Map<string, string>();
  if (uniquePaths.length === 0) return map;

  const { data, error } = await supabase.storage
    .from(EQUADOC_STORAGE_BUCKET)
    .createSignedUrls(uniquePaths, 3600);

  if (error || !data) return map;

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      map.set(entry.path, entry.signedUrl);
    }
  }
  return map;
}

function mapIssueRowToInspectionItem(
  row: IssueRow,
  signedUrlMap: Map<string, string>,
  userNameById: Map<string, string>
): DocumentInspectionItem {
  const meta = (row.region_meta ?? {}) as Record<string, unknown>;
  const fix = unwrapSingle(row.fixes);
  const cropPath =
    typeof meta.crop_storage_path === "string" ? meta.crop_storage_path : "";
  const signedCrop = cropPath ? signedUrlMap.get(cropPath) ?? null : null;
  const fallbackBase64 =
    typeof meta.crop_image_base64 === "string" ? meta.crop_image_base64 : null;

  const extractionOrigin = normalizeExtractionOrigin(
    fix?.extraction_origin ??
      (typeof meta.extraction_origin === "string"
        ? meta.extraction_origin
        : "heuristic_candidate")
  );

  const verifiedBy = fix?.verified_by
    ? userNameById.get(fix.verified_by) ?? "Course Staff"
    : typeof meta.verified_by_name === "string"
      ? meta.verified_by_name
      : undefined;

  return {
    id: row.id,
    workerElementId:
      typeof meta.worker_element_id === "string"
        ? meta.worker_element_id
        : undefined,
    originalElementId:
      typeof meta.original_element_id === "string"
        ? meta.original_element_id
        : undefined,
    documentId: row.document_id,
    slideNumber: row.page_number,
    slideTitle:
      typeof meta.slide_title === "string" && meta.slide_title.trim()
        ? meta.slide_title
        : `Slide ${row.page_number}`,
    issueType: row.issue_type,
    wcagRef: row.wcag_ref === "2.4.2" ? "2.4.6" : row.wcag_ref,
    extractionOrigin,
    latexOrText: fix?.draft_latex_or_text ?? "",
    contextCaption:
      typeof meta.context_caption === "string"
        ? cleanMathCaption(meta.context_caption, {
            elementId:
              typeof meta.worker_element_id === "string"
                ? meta.worker_element_id
                : null,
            latex: fix?.draft_latex_or_text ?? null,
          })
        : `Extracted from Slide ${row.page_number}.`,
    temmlCompilePassed: fix?.temml_compile_passed ?? true,
    status: row.status,
    verifiedBy,
    flagNote: typeof meta.flag_note === "string" ? meta.flag_note : undefined,
    cropImageBase64: signedCrop ?? fallbackBase64,
    imageSha256:
      typeof meta.image_sha256 === "string" ? meta.image_sha256 : null,
    suggestedDecorative: Boolean(meta.suggested_decorative),
    isDecorative: Boolean(meta.is_decorative),
    qualityNote: sanitizeQualityNote(
      typeof meta.quality_note === "string" ? meta.quality_note : null
    ),
    confidenceScore:
      typeof meta.confidence_score === "number"
        ? meta.confidence_score
        : undefined,
    needsManualEdit: Boolean(meta.needs_manual_edit),
    displayMode:
      meta.display_mode === "inline" ? "inline" : ("block" as const),
    isInline: Boolean(meta.is_inline),
    complexity:
      meta.complexity === "simple_inline" ? "simple_inline" : "expression",
    paragraphId:
      typeof meta.paragraph_id === "string" ? meta.paragraph_id : undefined,
    retriedViaWorker: Boolean(meta.retried_via_worker),
    corruptedGlyphs: Array.isArray(meta.corrupted_glyphs)
      ? meta.corrupted_glyphs.map((g) => String(g))
      : undefined,
    rawTextPreview:
      typeof meta.raw_text_preview === "string" ? meta.raw_text_preview : null,
    sourceLatex: typeof meta.source_latex === "string" ? meta.source_latex : null,
    walkthrough: normalizeWalkthrough(meta.walkthrough),
    diagnosticTier:
      meta.diagnostic_tier === "corrupted" ||
      meta.diagnostic_tier === "needs_fix"
        ? meta.diagnostic_tier
        : null,
    chartTable: normalizeChartTable(meta.chart_table),
    chartTableNote:
      typeof meta.chart_table_note === "string" ? meta.chart_table_note : null,
    figureKind:
      typeof meta.figure_kind === "string"
        ? (meta.figure_kind as DocumentInspectionItem["figureKind"])
        : null,
    longDescription: Array.isArray(meta.long_description)
      ? meta.long_description
          .map((line) => String(line ?? "").trim())
          .filter((line) => line.length > 0)
      : undefined,
    ocrText: typeof meta.ocr_text === "string" ? meta.ocr_text : null,
    ocrTextBlocks: Array.isArray(meta.ocr_text_blocks)
      ? (meta.ocr_text_blocks as DocumentInspectionItem["ocrTextBlocks"])
      : undefined,
    occurrences:
      typeof meta.occurrences === "number" ? meta.occurrences : undefined,
    otherSlides: Array.isArray(meta.other_slides)
      ? meta.other_slides
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n))
      : undefined,
    mergedBlocks:
      typeof meta.merged_blocks === "number" ? meta.merged_blocks : undefined,
    checks: parseChecks(meta.checks),
    docCheckTotals: parseChecks(meta.doc_check_totals),
    draftState:
      meta.draft_state === "pending" ||
      meta.draft_state === "done" ||
      meta.draft_state === "failed"
        ? meta.draft_state
        : null,
  };
}

function summarizeImageDrafts(
  items: readonly DocumentInspectionItem[]
): Pick<CourseDocumentItem, "imageDrafts"> {
  const requested = items.filter((i) => i.draftState);
  if (requested.length === 0) return {};
  const done = requested.filter((i) => i.draftState !== "pending").length;
  const failed = requested.filter((i) => i.draftState === "failed").length;
  return { imageDrafts: { total: requested.length, done, failed } };
}

function mapDocumentRowToCourseDoc(
  row: DocumentRow,
  items: readonly DocumentInspectionItem[],
  openFlagCount: number,
  userNameById: Map<string, string>,
  publishedVersion?: number
): CourseDocumentItem {
  const slidesCount = Math.max(
    1,
    row.slide_or_page_count || row.slides_json?.length || 1
  );
  // Totals stored with the issues at upload (lib/readiness.ts). Documents stored before
  // that count only their issues as checks, as this function did before.
  const storedTotals = items.find((i) => i.docCheckTotals)?.docCheckTotals;
  const totals = storedTotals ?? {
    equations: items.filter((i) => isFormulaIssue(i.issueType)).length,
    images: items.filter(
      (i) =>
        i.issueType === "missing_alt" ||
        i.issueType === "chart_image" ||
        i.issueType === "image_only_slide"
    ).length,
    titles: slidesCount,
  };
  const equationsTotal = totals.equations;
  const imagesTotal = totals.images;
  const headingsTotal = totals.titles;
  const summary = computeReadiness(totals, items);
  const equationsVerified = summary.equationsVerified;
  const imagesWithAltVerified = summary.imagesWithAltVerified;
  const headingsVerified = summary.headingsVerified;
  const computedScore =
    row.status === "published"
      ? 100
      : items.length > 0 || storedTotals
        ? summary.readinessScore
        : Math.round(row.readiness_score ?? 0);

  return {
    id: row.id,
    courseId: row.course_id,
    weekLabel: row.week_label || "Week 1",
    title: row.title,
    fileType: row.file_type,
    slideCount: slidesCount,
    equationsTotal,
    equationsVerified:
      row.status === "published" ? equationsTotal : equationsVerified,
    imagesTotal,
    imagesWithAltVerified:
      row.status === "published" ? imagesTotal : imagesWithAltVerified,
    headingsTotal,
    headingsVerified:
      row.status === "published" ? headingsTotal : headingsVerified,
    imageOnlySlides: items.filter((i) => i.issueType === "image_only_slide")
      .length,
    openFlags: openFlagCount,
    readinessScore: computedScore,
    status: row.status === "published" ? "published" : "reviewing",
    ...(publishedVersion && publishedVersion > 0 ? { publishedVersion } : {}),
    rightsLabel:
      row.source_rights_attestation === "private_accommodation"
        ? "Private Study"
        : "Author Authorized",
    uploadedBy:
      (row.uploaded_by && userNameById.get(row.uploaded_by)) || "Course Staff",
    ...(row.uploaded_by ? { uploadedById: row.uploaded_by } : {}),
    updatedAt: formatRelativeTime(row.updated_at || row.created_at),
    ...summarizeImageDrafts(items),
  };
}

function mapCourseRowToCard(
  row: CourseRow,
  docs: readonly CourseDocumentItem[],
  members: readonly CourseMemberItem[],
  itemsByDocId: Record<string, DocumentInspectionItem[]>,
  userNameById: Map<string, string>
): CourseCardItem {
  const lecturerMember = members.find((m) => m.role === "lecturer");
  const assistantMember = members.find((m) => m.role === "assistant");
  const volunteerMember = members.find((m) => m.role === "volunteer");
  const creatorName = row.created_by ? userNameById.get(row.created_by) : undefined;
  const coordinator =
    row.workspace_mode === "private_accommodation"
      ? volunteerMember?.fullName ||
        creatorName ||
        lecturerMember?.fullName ||
        "Private Study Host"
      : lecturerMember?.fullName ||
        assistantMember?.fullName ||
        creatorName ||
        "Course Coordinator";
  const assistantCount = Math.max(
    1,
    members.filter(
      (m) => m.role === "assistant" || m.role === "lecturer"
    ).length
  );

  const deckCount = docs.length;
  const slideCount = docs.reduce((s, d) => s + d.slideCount, 0);
  const equationCount = docs.reduce((s, d) => s + d.equationsTotal, 0);
  const avgReadiness =
    deckCount > 0
      ? Math.round(
          docs.reduce((s, d) => s + d.readinessScore, 0) / deckCount
        )
      : 0;
  const allPublished =
    deckCount > 0 && docs.every((d) => d.status === "published");

  let previewLatex: string | undefined;
  for (const doc of docs) {
    const firstFormula = (itemsByDocId[doc.id] ?? []).find(
      (i) => isFormulaIssue(i.issueType) && i.latexOrText.trim().length > 0
    );
    if (firstFormula) {
      previewLatex = firstFormula.latexOrText;
      break;
    }
  }
  if (!previewLatex && row.course_code.toUpperCase().startsWith("MA12")) {
    previewLatex = String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{2} (4 - x^2)\,dx = \frac{19}{6}`;
  }

  return {
    id: row.id,
    courseCode: row.course_code,
    shortCode: row.course_code.slice(0, 4).toUpperCase(),
    courseName: row.course_name,
    department: row.department || "STEM",
    coordinator,
    createdBy: row.created_by ? String(row.created_by) : undefined,
    assistantCount,
    workspaceMode: row.workspace_mode,
    inviteCode: row.invite_code_hash,
    deckCount,
    slideCount,
    equationCount,
    readinessScore: avgReadiness,
    status: allPublished ? "verified" : "reviewing",
    previewKind: inferPreviewKind(row.course_code, row.department),
    previewLatex,
    featuredDocId: docs[0]?.id ?? "",
  };
}

function buildFlagsForCourse(
  courseId: string,
  reports: readonly ReaderReportRow[],
  docsById: Map<string, CourseDocumentItem>,
  issuesById: Map<string, DocumentInspectionItem>
): CourseFlagItem[] {
  const out: CourseFlagItem[] = [];
  for (const report of reports) {
    const item = issuesById.get(report.issue_id);
    if (!item) continue;
    const doc = docsById.get(item.documentId);
    if (!doc || doc.courseId !== courseId) continue;

    const reporterObj = unwrapSingle(report.users);
    const wcagRef =
      report.category === "math_readout_issue"
        ? "1.3.1"
        : report.category === "unclear_alt"
          ? "1.1.1"
          : "1.3.2";

    out.push({
      id: report.id,
      courseId,
      documentId: doc.id,
      docWeekLabel: doc.weekLabel,
      docTitle: doc.title,
      issueId: item.id,
      slideNumber: item.slideNumber,
      slideTitle: item.slideTitle,
      category: report.category,
      wcagRef,
      isFormula: isFormulaIssue(item.issueType),
      latexOrText: item.latexOrText,
      studentNote: report.note,
      reportedBy: reporterObj?.full_name || "Student Reader",
      reportedAt: formatRelativeTime(report.created_at),
      status: report.status,
      resolvedBy:
        report.status === "resolved" ? item.verifiedBy ?? "Teaching Staff" : undefined,
      resolutionNote:
        report.status === "resolved"
          ? "Verified in Side-by-Side Review and synced to Accessible HTML5 Reader."
          : undefined,
    });
  }
  return out;
}

/**
 * Loads the complete authenticated user workspace directly from Supabase
 * PostgreSQL + Signed URLs from Private Storage bucket `equadoc-slides`.
 */
export async function loadSupabaseWorkspaceState(
  userId: string,
  client?: SupabaseClient
): Promise<ServerWorkspaceDb> {
  const supabase = await getUserSupabaseClient(client);

  const [{ data: memberLinks }, { data: createdCourses }] = await Promise.all([
    supabase.from("course_members").select("course_id").eq("user_id", userId),
    supabase.from("courses").select("id").eq("created_by", userId),
  ]);

  const courseIds = Array.from(
    new Set([
      ...(memberLinks ?? []).map((r) => String(r.course_id)),
      ...(createdCourses ?? []).map((r) => String(r.id)),
    ])
  );

  if (courseIds.length === 0) {
    return {
      customCourses: [],
      courseOverrides: {},
      customDocuments: [],
      documentOverrides: {},
      slidesByDocId: {},
      itemsByDocId: {},
      flagsByCourseId: {},
      membersByCourseId: {},
    };
  }

  // One parallel round trip for every table scoped to the user's courses.
  // Issues, outputs and reports filter through an inner join on their parent
  // document's course, so RLS applies exactly as before.
  const [
    { data: courseRows },
    { data: allMemberRows },
    { data: docRows },
    { data: issueRows },
    { data: outputRows },
    { data: reportRows },
  ] = await Promise.all([
    supabase
      .from("courses")
      .select("*")
      .in("id", courseIds)
      .order("created_at", { ascending: false }),
    supabase
      .from("course_members")
      .select("course_id, user_id, role, joined_at, users(id, email, full_name)")
      .in("course_id", courseIds),
    supabase
      .from("documents")
      .select("*")
      .in("course_id", courseIds)
      .order("created_at", { ascending: false }),
    supabase
      .from("issues")
      .select("*, fixes(*), documents!inner(course_id)")
      .in("documents.course_id", courseIds)
      .order("page_number", { ascending: true }),
    supabase
      .from("accessible_outputs")
      .select(
        "document_id, version_number, html_bundle_path, documents!inner(course_id)"
      )
      .in("documents.course_id", courseIds)
      .neq("html_bundle_path", ""),
    supabase
      .from("reader_reports")
      .select(
        "*, users:reported_by(full_name), issues!inner(documents!inner(course_id))"
      )
      .in("issues.documents.course_id", courseIds)
      .order("created_at", { ascending: false }),
  ]);

  const typedCourses = (courseRows ?? []) as CourseRow[];
  const typedMembers = (allMemberRows ?? []) as CourseMemberRow[];
  const typedDocs = (docRows ?? []) as DocumentRow[];
  const visibleDocIds = new Set(typedDocs.map((d) => d.id));
  const typedIssues = stripJoin<IssueRow>(issueRows, "documents").filter((i) =>
    visibleDocIds.has(i.document_id)
  );
  const visibleIssueIds = new Set(typedIssues.map((i) => i.id));
  const publishedVersionByDocId = buildPublishedVersionMap(
    stripJoin<AccessibleOutputVersionRow>(outputRows, "documents").filter((o) =>
      visibleDocIds.has(o.document_id)
    )
  );
  const typedReports = stripJoin<ReaderReportRow>(reportRows, "issues").filter(
    (r) => visibleIssueIds.has(r.issue_id)
  );

  // Collect all user IDs so we resolve names cleanly
  const userIdsToResolve = new Set<string>();
  for (const c of typedCourses) {
    if (c.created_by) userIdsToResolve.add(c.created_by);
  }
  for (const d of typedDocs) {
    if (d.uploaded_by) userIdsToResolve.add(d.uploaded_by);
  }
  for (const i of typedIssues) {
    const fix = unwrapSingle(i.fixes);
    if (fix?.verified_by) userIdsToResolve.add(fix.verified_by);
  }

  const userNameById = new Map<string, string>();
  for (const m of typedMembers) {
    const u = unwrapSingle(m.users);
    if (u?.full_name) {
      userNameById.set(m.user_id, u.full_name);
    }
  }
  const missingUserIds = Array.from(userIdsToResolve).filter(
    (id) => !userNameById.has(id)
  );

  const cropPaths: string[] = [];
  for (const issue of typedIssues) {
    const path = issue.region_meta?.crop_storage_path;
    if (typeof path === "string" && path.length > 0) {
      cropPaths.push(path);
    }
  }

  // Name lookup and crop URL signing (one batch call) are independent.
  const [extraUsers, signedUrlMap] = await Promise.all([
    missingUserIds.length > 0
      ? supabase
          .from("users")
          .select("id, full_name")
          .in("id", missingUserIds)
          .then(({ data }) => data ?? [])
      : Promise.resolve([] as { id: string; full_name: string | null }[]),
    createSignedUrlMap(cropPaths, supabase),
  ]);
  for (const u of extraUsers) {
    if (u.full_name) userNameById.set(u.id, u.full_name);
  }

  const itemsByDocId: Record<string, DocumentInspectionItem[]> = {};
  const issuesById = new Map<string, DocumentInspectionItem>();
  for (const row of typedIssues) {
    const mapped = mapIssueRowToInspectionItem(row, signedUrlMap, userNameById);
    if (!itemsByDocId[row.document_id]) itemsByDocId[row.document_id] = [];
    itemsByDocId[row.document_id].push(mapped);
    issuesById.set(mapped.id, mapped);
  }

  const openFlagsByDocId = new Map<string, number>();
  for (const rep of typedReports) {
    if (rep.status !== "open") continue;
    const item = issuesById.get(rep.issue_id);
    if (item) {
      openFlagsByDocId.set(
        item.documentId,
        (openFlagsByDocId.get(item.documentId) ?? 0) + 1
      );
    }
  }

  const customDocuments: CourseDocumentItem[] = [];
  const slidesByDocId: Record<string, SlideDocument[]> = {};
  const docsById = new Map<string, CourseDocumentItem>();

  for (const row of typedDocs) {
    const docItems = itemsByDocId[row.id] ?? [];
    const docCard = mapDocumentRowToCourseDoc(
      row,
      docItems,
      openFlagsByDocId.get(row.id) ?? 0,
      userNameById,
      publishedVersionByDocId.get(row.id)
    );
    customDocuments.push(docCard);
    docsById.set(docCard.id, docCard);
    slidesByDocId[docCard.id] = Array.isArray(row.slides_json)
      ? row.slides_json
      : [];
  }

  const membersByCourseId: Record<string, CourseMemberItem[]> = {};
  for (const m of typedMembers) {
    const u = unwrapSingle(m.users);
    const fullName = u?.full_name || "Campus Member";
    const email = u?.email || "member@equaldoc.example";
    if (!membersByCourseId[m.course_id]) membersByCourseId[m.course_id] = [];
    membersByCourseId[m.course_id].push({
      id: m.user_id,
      courseId: m.course_id,
      fullName,
      email,
      initials: deriveInitials(fullName),
      role: m.role,
      permissionSummary: getRolePermissionSummary(m.role),
      contributionStat: `Joined ${formatRelativeTime(m.joined_at)}`,
      joinedAt: formatRelativeTime(m.joined_at),
    });
  }

  const flagsByCourseId: Record<string, CourseFlagItem[]> = {};
  const customCourses: CourseCardItem[] = [];
  for (const c of typedCourses) {
    const cDocs = customDocuments.filter((d) => d.courseId === c.id);
    const cMembers = membersByCourseId[c.id] ?? [];
    flagsByCourseId[c.id] = buildFlagsForCourse(
      c.id,
      typedReports,
      docsById,
      issuesById
    );
    customCourses.push(
      mapCourseRowToCard(c, cDocs, cMembers, itemsByDocId, userNameById)
    );
  }

  return {
    customCourses,
    courseOverrides: {},
    customDocuments,
    documentOverrides: {},
    slidesByDocId,
    itemsByDocId,
    flagsByCourseId,
    membersByCourseId,
  };
}

export async function getSupabaseCourseBundle(
  courseId: string,
  client?: SupabaseClient
): Promise<{
  course: CourseCardItem;
  documents: CourseDocumentItem[];
  flags: CourseFlagItem[];
  members: CourseMemberItem[];
} | null> {
  if (!isValidUuid(courseId)) return null;
  const supabase = await getUserSupabaseClient(client);

  // Level 1: every course-scoped table in one parallel round trip. Issues,
  // outputs and reports are filtered through an inner join on their parent
  // document (and that document's course), so RLS applies exactly as before.
  const [
    { data: cRow },
    { data: memberRows },
    { data: docRows },
    { data: issueRows },
    { data: outputRows },
    { data: reportRows },
  ] = await Promise.all([
    supabase.from("courses").select("*").eq("id", courseId).maybeSingle(),
    supabase
      .from("course_members")
      .select("course_id, user_id, role, joined_at, users(id, email, full_name)")
      .eq("course_id", courseId),
    supabase
      .from("documents")
      .select("*")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false }),
    supabase
      .from("issues")
      .select("*, fixes(*), documents!inner(course_id)")
      .eq("documents.course_id", courseId)
      .order("page_number", { ascending: true }),
    supabase
      .from("accessible_outputs")
      .select(
        "document_id, version_number, html_bundle_path, documents!inner(course_id)"
      )
      .eq("documents.course_id", courseId)
      .neq("html_bundle_path", ""),
    supabase
      .from("reader_reports")
      .select(
        "*, users:reported_by(full_name), issues!inner(documents!inner(course_id))"
      )
      .eq("issues.documents.course_id", courseId)
      .order("created_at", { ascending: false }),
  ]);
  if (!cRow) return null;

  const typedCourse = cRow as CourseRow;
  const typedMembers = (memberRows ?? []) as CourseMemberRow[];
  const typedDocs = (docRows ?? []) as DocumentRow[];
  const visibleDocIds = new Set(typedDocs.map((d) => d.id));
  const typedIssues = stripJoin<IssueRow>(issueRows, "documents").filter((i) =>
    visibleDocIds.has(i.document_id)
  );
  const visibleIssueIds = new Set(typedIssues.map((i) => i.id));
  const publishedVersionByDocId = buildPublishedVersionMap(
    stripJoin<AccessibleOutputVersionRow>(outputRows, "documents").filter((o) =>
      visibleDocIds.has(o.document_id)
    )
  );
  const typedReports = stripJoin<ReaderReportRow>(reportRows, "issues").filter(
    (r) => visibleIssueIds.has(r.issue_id)
  );

  const userNameById = new Map<string, string>();
  for (const m of typedMembers) {
    const u = unwrapSingle(m.users);
    if (u?.full_name) userNameById.set(m.user_id, u.full_name);
  }
  const missingIds = [
    typedCourse.created_by,
    ...typedDocs.map((d) => d.uploaded_by),
  ].filter((id): id is string => Boolean(id && !userNameById.has(id)));

  // Level 2: name lookup and crop URL signing are independent of each other.
  const [extraUsers, signedUrlMap] = await Promise.all([
    missingIds.length > 0
      ? supabase
          .from("users")
          .select("id, full_name")
          .in("id", missingIds)
          .then(({ data }) => data ?? [])
      : Promise.resolve([] as { id: string; full_name: string | null }[]),
    createSignedUrlMap(
      typedIssues
        .map((i) => i.region_meta?.crop_storage_path)
        .filter((p): p is string => typeof p === "string"),
      supabase
    ),
  ]);
  for (const u of extraUsers) {
    if (u.full_name) userNameById.set(u.id, u.full_name);
  }

  const itemsByDocId: Record<string, DocumentInspectionItem[]> = {};
  const issuesById = new Map<string, DocumentInspectionItem>();
  for (const i of typedIssues) {
    const mapped = mapIssueRowToInspectionItem(i, signedUrlMap, userNameById);
    if (!itemsByDocId[i.document_id]) itemsByDocId[i.document_id] = [];
    itemsByDocId[i.document_id].push(mapped);
    issuesById.set(mapped.id, mapped);
  }

  const openFlagsByDocId = new Map<string, number>();
  for (const r of typedReports) {
    if (r.status !== "open") continue;
    const item = issuesById.get(r.issue_id);
    if (item) {
      openFlagsByDocId.set(
        item.documentId,
        (openFlagsByDocId.get(item.documentId) ?? 0) + 1
      );
    }
  }

  const docs = typedDocs.map((d) =>
    mapDocumentRowToCourseDoc(
      d,
      itemsByDocId[d.id] ?? [],
      openFlagsByDocId.get(d.id) ?? 0,
      userNameById,
      publishedVersionByDocId.get(d.id)
    )
  );
  const docsById = new Map(docs.map((d) => [d.id, d]));

  const members: CourseMemberItem[] = typedMembers.map((m) => {
    const u = unwrapSingle(m.users);
    const fullName = u?.full_name || "Campus Member";
    return {
      id: m.user_id,
      courseId,
      fullName,
      email: u?.email || "member@equaldoc.example",
      initials: deriveInitials(fullName),
      role: m.role,
      permissionSummary: getRolePermissionSummary(m.role),
      contributionStat: `Joined ${formatRelativeTime(m.joined_at)}`,
      joinedAt: formatRelativeTime(m.joined_at),
    };
  });

  const flags = buildFlagsForCourse(courseId, typedReports, docsById, issuesById);
  const course = mapCourseRowToCard(
    typedCourse,
    docs,
    members,
    itemsByDocId,
    userNameById
  );

  return { course, documents: docs, flags, members };
}

export async function getSupabaseDocumentBundle(
  courseId: string,
  docId: string,
  client?: SupabaseClient
): Promise<{
  document: CourseDocumentItem;
  items: DocumentInspectionItem[];
  slides: SlideDocument[];
} | null> {
  if (!isValidUuid(docId)) return null;
  const supabase = await getUserSupabaseClient(client);

  // Level 1: the document and everything keyed by its id, in parallel.
  const [
    { data: dRow },
    { data: issueRows },
    { data: outputRows },
    { count: openReportCount },
  ] = await Promise.all([
    supabase.from("documents").select("*").eq("id", docId).maybeSingle(),
    supabase
      .from("issues")
      .select("*, fixes(*)")
      .eq("document_id", docId)
      .order("page_number", { ascending: true }),
    supabase
      .from("accessible_outputs")
      .select("document_id, version_number, html_bundle_path")
      .eq("document_id", docId)
      .neq("html_bundle_path", ""),
    supabase
      .from("reader_reports")
      .select("id, issues!inner(document_id)", { count: "exact", head: true })
      .eq("issues.document_id", docId)
      .eq("status", "open"),
  ]);
  if (!dRow) return null;

  const typedDoc = dRow as DocumentRow;
  const typedIssues = (issueRows ?? []) as IssueRow[];
  const publishedVersionByDocId = buildPublishedVersionMap(
    outputRows as AccessibleOutputVersionRow[] | null
  );
  const openFlagCount = typedIssues.length > 0 ? openReportCount ?? 0 : 0;

  // Level 2: member names, uploader name and crop URL signing, in parallel.
  const [{ data: memberRows }, uploaderName, signedUrlMap] = await Promise.all([
    supabase
      .from("course_members")
      .select("user_id, users(full_name)")
      .eq("course_id", typedDoc.course_id),
    typedDoc.uploaded_by
      ? supabase
          .from("users")
          .select("full_name")
          .eq("id", typedDoc.uploaded_by)
          .maybeSingle()
          .then(({ data }) => (data?.full_name as string | undefined) ?? null)
      : Promise.resolve(null),
    createSignedUrlMap(
      typedIssues
        .map((i) => i.region_meta?.crop_storage_path)
        .filter((p): p is string => typeof p === "string"),
      supabase
    ),
  ]);

  const userNameById = new Map<string, string>();
  for (const m of memberRows ?? []) {
    const u = unwrapSingle(
      m.users as unknown as { full_name: string } | { full_name: string }[] | null
    );
    if (u?.full_name) userNameById.set(String(m.user_id), u.full_name);
  }
  if (
    typedDoc.uploaded_by &&
    !userNameById.has(typedDoc.uploaded_by) &&
    uploaderName
  ) {
    userNameById.set(typedDoc.uploaded_by, uploaderName);
  }

  const items = typedIssues.map((row) =>
    mapIssueRowToInspectionItem(row, signedUrlMap, userNameById)
  );
  const document = mapDocumentRowToCourseDoc(
    { ...typedDoc, course_id: courseId || typedDoc.course_id },
    items,
    openFlagCount,
    userNameById,
    publishedVersionByDocId.get(docId)
  );

  return {
    document,
    items,
    slides: Array.isArray(typedDoc.slides_json) ? typedDoc.slides_json : [],
  };
}

/**
 * Uploads raw slide binary + crop PNGs to private bucket `equadoc-slides`,
 * inserts document + issues + fixes into Supabase Postgres, and returns the
 * persisted records with real UUIDs & Signed URLs.
 */
export async function saveInspectedDocumentToSupabase(params: {
  userId: string;
  verifiedByUserId?: string | null;
  courseId: string;
  document: CourseDocumentItem;
  slides: SlideDocument[];
  items: DocumentInspectionItem[];
  fileBuffer?: Buffer;
  existingStoragePath?: string;
  contentType?: string;
  client?: SupabaseClient;
}): Promise<{
  document: CourseDocumentItem;
  items: DocumentInspectionItem[];
}> {
  const supabase = await getUserSupabaseClient(params.client);
  const docId = normalizeUuidOrNew(params.document.id);
  const courseId = normalizeUuidOrNew(params.courseId);

  // Verify course exists & is accessible to this caller under RLS
  const { data: existingCourse } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .maybeSingle();

  if (!existingCourse) {
    throw new Error(
      `Course ${courseId} does not exist in Supabase courses table yet.`
    );
  }

  // Count existing docs in this course when sequential Week label is omitted
  const { count: existingDocsCount } = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);

  const weekLabel =
    params.document.weekLabel?.trim() || `Week ${(existingDocsCount ?? 0) + 1}`;
  // The uploader's own file name is never kept, neither here nor in Storage
  const storedFileName = `source.${params.document.fileType}`;
  const deckStoragePath =
    params.existingStoragePath || `${courseId}/${docId}/${storedFileName}`;

  if (
    !params.existingStoragePath &&
    params.fileBuffer &&
    params.fileBuffer.byteLength > 0
  ) {
    const { error: deckUploadErr } = await supabase.storage
      .from(EQUADOC_STORAGE_BUCKET)
      .upload(deckStoragePath, params.fileBuffer, {
        contentType:
          params.contentType ||
          (params.document.fileType === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
        upsert: true,
      });
    if (deckUploadErr) {
      throw new Error(
        `Failed to upload lecture file to Storage: ${deckUploadErr.message}`
      );
    }
  }

  // Upload crop PNGs in batches of 6 to avoid socket bursts
  const cropPathByElement = new Map<string, string>();
  const signedCropUrlByPath = new Map<string, string>();
  const itemsWithCrops = params.items.filter(
    (item) =>
      typeof item.cropImageBase64 === "string" &&
      item.cropImageBase64.startsWith("data:image/")
  );

  for (let i = 0; i < itemsWithCrops.length; i += 6) {
    const batch = itemsWithCrops.slice(i, i + 6);
    await Promise.all(
      batch.map(async (item) => {
        const b64 = item.cropImageBase64!;
        const commaIdx = b64.indexOf(",");
        if (commaIdx === -1) return;
        const mime =
          b64.slice(5, commaIdx).split(";")[0] || "image/png";
        const buf = Buffer.from(b64.slice(commaIdx + 1), "base64");
        const safeId = item.id.replace(/[^a-zA-Z0-9_-]+/g, "-");
        const cropPath = `${courseId}/${docId}/crops/${safeId}.png`;
        const { error: upErr } = await supabase.storage
          .from(EQUADOC_STORAGE_BUCKET)
          .upload(cropPath, buf, { contentType: mime, upsert: true });
        if (!upErr) {
          cropPathByElement.set(item.id, cropPath);
        }
      })
    );
  }

  const signedMap = await createSignedUrlMap(
    Array.from(cropPathByElement.values()),
    supabase
  );
  for (const [path, url] of signedMap.entries()) {
    signedCropUrlByPath.set(path, url);
  }

  const attestation =
    params.document.rightsLabel === "Private Study"
      ? "private_accommodation"
      : "author_authorized";

  const { error: docErr } = await supabase.from("documents").insert({
    id: docId,
    course_id: courseId,
    uploaded_by: params.userId,
    week_label: weekLabel,
    title: params.document.title,
    file_name: storedFileName,
    file_type: params.document.fileType,
    source_rights_attestation: attestation,
    storage_path: deckStoragePath,
    slide_or_page_count: params.document.slideCount,
    readiness_score: params.document.readinessScore,
    status: params.document.status === "published" ? "published" : "reviewing",
    slides_json: params.slides,
  });

  if (docErr) {
    throw new Error(`Failed to insert document into Supabase: ${docErr.message}`);
  }

  // Remap items to real Postgres UUIDs and insert issues + fixes
  const persistedItems: DocumentInspectionItem[] = [];
  const issueInserts: Record<string, unknown>[] = [];
  const fixInserts: Record<string, unknown>[] = [];

  for (const item of params.items) {
    const issueUuid = randomUUID();
    const cropPath = cropPathByElement.get(item.id) ?? null;
    const signedUrl = cropPath ? signedCropUrlByPath.get(cropPath) ?? null : null;

    issueInserts.push({
      id: issueUuid,
      document_id: docId,
      page_number: item.slideNumber,
      issue_type: item.issueType,
      wcag_ref: normalizeWcagRef(item.wcagRef),
      region_meta: {
        original_element_id: item.id,
        worker_element_id: item.workerElementId ?? null,
        image_sha256: item.imageSha256 ?? null,
        slide_title: item.slideTitle,
        context_caption: item.contextCaption,
        extraction_origin: item.extractionOrigin,
        crop_storage_path: cropPath,
        suggested_decorative: item.suggestedDecorative ?? false,
        is_decorative: item.isDecorative ?? false,
        quality_note: sanitizeQualityNote(item.qualityNote) ?? null,
        confidence_score: item.confidenceScore ?? null,
        needs_manual_edit: item.needsManualEdit ?? false,
        display_mode: item.displayMode ?? "block",
        is_inline: item.isInline ?? false,
        complexity: item.complexity ?? "expression",
        paragraph_id: item.paragraphId ?? null,
        retried_via_worker: item.retriedViaWorker ?? false,
        corrupted_glyphs: item.corruptedGlyphs ?? null,
        raw_text_preview: item.rawTextPreview ?? null,
        source_latex: item.sourceLatex ?? null,
        diagnostic_tier: item.diagnosticTier ?? null,
        chart_table: item.chartTable ?? null,
        chart_table_note: item.chartTableNote ?? null,
        figure_kind: item.figureKind ?? null,
        long_description: item.longDescription ?? null,
        ocr_text: item.ocrText ?? null,
        ocr_text_blocks: item.ocrTextBlocks ?? null,
        occurrences: item.occurrences ?? null,
        other_slides: item.otherSlides ?? null,
        merged_blocks: item.mergedBlocks ?? null,
        checks: item.checks ?? null,
        draft_state: item.draftState ?? null,
        doc_check_totals: {
          equations: params.document.equationsTotal,
          images: params.document.imagesTotal,
          titles: params.document.headingsTotal,
        },
      },
      status: item.status,
    });

    const isFormula = isFormulaIssue(item.issueType);
    const compiledMath = isFormula
      ? compileLatexToMathML(item.latexOrText, {
          displayMode: item.displayMode !== "inline",
          annotate: true,
        })
      : null;
    const semanticTableHtml = item.chartTable
      ? buildSemanticTableHtml(item.chartTable)
      : null;

    fixInserts.push({
      id: randomUUID(),
      issue_id: issueUuid,
      fix_format: semanticTableHtml
        ? "semantic_table_html"
        : normalizeFixFormat(item.issueType),
      extraction_origin: normalizeExtractionOrigin(item.extractionOrigin),
      draft_latex_or_text: item.latexOrText,
      validated_mathml_or_html: isFormula
        ? compiledMath?.mathml ?? ""
        : semanticTableHtml ?? item.latexOrText,
      temml_compile_passed: isFormula
        ? (compiledMath?.valid ?? item.temmlCompilePassed)
        : true,
      verified_by:
        item.status === "verified"
          ? (params.verifiedByUserId ?? params.userId)
          : null,
      verified_at:
        item.status === "verified" ? new Date().toISOString() : null,
    });

    persistedItems.push({
      ...item,
      id: issueUuid,
      documentId: docId,
      cropImageBase64: signedUrl ?? item.cropImageBase64,
    });
  }

  if (issueInserts.length > 0) {
    const { error: issErr } = await supabase.from("issues").insert(issueInserts);
    if (issErr) {
      throw new Error(`Failed to insert issues into Supabase: ${issErr.message}`);
    }
    const { error: fixErr } = await supabase.from("fixes").insert(fixInserts);
    if (fixErr) {
      throw new Error(`Failed to insert fixes into Supabase: ${fixErr.message}`);
    }
  }

  return {
    document: {
      ...params.document,
      fileName: undefined,
      id: docId,
      courseId,
      weekLabel,
      uploadedById: params.userId,
      updatedAt: "Just now",
    },
    items: persistedItems,
  };
}

export interface DemoAccountSeedInput {
  id: string;
  email: string;
  fullName: string;
  role: CourseRole;
}

export interface DemoDocSeedInput {
  courseId: string;
  document: CourseDocumentItem;
  slides: SlideDocument[];
  items: DocumentInspectionItem[];
  publish: boolean;
  /** This deck's own source file, when it is not the shared one. */
  fileBuffer?: Buffer;
}

/**
 * High-speed batched demo workspace seeder for Supabase PostgreSQL & Storage.
 * Legitimate service-role boundary: provisions multi-user demo accounts
 * (`Naufal`, `Evan`, `Rayhan`, `Rayka`) and seeds the `MA1201` and `SC1001` Official
 * Classrooms and isolated `IF3120` Private Study in one pass, then returns the
 * signed-in caller's RLS-filtered workspace snapshot.
 */
export async function seedFullDemoWorkspaceInSupabase(params: {
  userId: string;
  userEmail: string;
  userFullName: string;
  demoAccounts: readonly DemoAccountSeedInput[];
  calcCourse: CourseCardItem;
  crypCourse: CourseCardItem;
  /** Left out when its deck could not be inspected. */
  cityCourse?: CourseCardItem;
  docs: readonly DemoDocSeedInput[];
  fileBuffer?: Buffer;
  contentType?: string;
}): Promise<{ alreadySeeded: boolean; state: ServerWorkspaceDb }> {
  const admin = createSupabaseAdminClient();
  const cleanUserEmail = params.userEmail.trim().toLowerCase();

  // 1. Ensure current signed-in user exists cleanly in public.users
  await admin.from("users").upsert(
    {
      id: params.userId,
      email: cleanUserEmail,
      full_name: params.userFullName,
    },
    { onConflict: "id" }
  );

  // 2. Check for existing demo courses. A demo persona may not belong to both
  // (the lecturer is kept out of the private workspace), so look across all personas.
  const allDemoEmails = params.demoAccounts.map((a) => a.email.trim().toLowerCase());
  const lookupUserIds = [params.userId];
  if (allDemoEmails.includes(cleanUserEmail)) {
    const { data: personas } = await admin
      .from("users")
      .select("id")
      .in("email", allDemoEmails);
    for (const p of personas ?? []) lookupUserIds.push(String(p.id));
  }
  const { data: memberLinks } = await admin
    .from("course_members")
    .select("course_id, courses(id, course_code)")
    .in("user_id", lookupUserIds);

  let calcCourseId: string | null = null;
  let crypCourseId: string | null = null;
  let cityCourseId: string | null = null;
  for (const link of memberLinks ?? []) {
    const c = unwrapSingle(
      (link as { courses?: { id: string; course_code: string } | { id: string; course_code: string }[] | null })
        .courses
    );
    if (c?.course_code === "MA1201") calcCourseId = c.id;
    if (c?.course_code === "IF3120") crypCourseId = c.id;
    if (c?.course_code === "SC1001") cityCourseId = c.id;
  }

  const candidateCourseIds = [calcCourseId, crypCourseId, cityCourseId].filter(
    (id): id is string => Boolean(id)
  );
  const existingDocCountByCourse = new Map<string, number>();
  if (candidateCourseIds.length > 0) {
    const { data: existingDocs } = await admin
      .from("documents")
      .select("id, course_id")
      .in("course_id", candidateCourseIds);
    for (const d of existingDocs ?? []) {
      const cid = String(d.course_id);
      existingDocCountByCourse.set(
        cid,
        (existingDocCountByCourse.get(cid) ?? 0) + 1
      );
    }
  }

  if (
    calcCourseId &&
    crypCourseId &&
    (existingDocCountByCourse.get(calcCourseId) ?? 0) > 0 &&
    (existingDocCountByCourse.get(crypCourseId) ?? 0) > 0 &&
    (!params.cityCourse ||
      (cityCourseId && (existingDocCountByCourse.get(cityCourseId) ?? 0) > 0))
  ) {
    return {
      alreadySeeded: true,
      state: await loadSupabaseWorkspaceState(params.userId),
    };
  }

  // 3. Resolve or provision all 4 demo accounts concurrently so created_by reflects true owners
  const demoEmails = params.demoAccounts.map((a) => a.email.trim().toLowerCase());
  const { data: foundUsers } = await admin
    .from("users")
    .select("id, email")
    .in("email", demoEmails);

  const userIdByEmail = new Map<string, string>();
  userIdByEmail.set(cleanUserEmail, params.userId);
  for (const row of foundUsers ?? []) {
    if (row.email && row.id) {
      userIdByEmail.set(String(row.email).trim().toLowerCase(), String(row.id));
    }
  }

  const missingAccounts = params.demoAccounts.filter(
    (a) => !userIdByEmail.has(a.email.trim().toLowerCase())
  );

  if (missingAccounts.length > 0) {
    const createdProfiles: { id: string; email: string; full_name: string }[] = [];
    await Promise.all(
      missingAccounts.map(async (acc) => {
        const email = acc.email.trim().toLowerCase();
        const created = await admin.auth.admin.createUser({
          email,
          password: `EquadocDemo-${randomUUID().slice(0, 8)}!`,
          email_confirm: true,
          user_metadata: {
            full_name: acc.fullName,
            role: acc.role,
          },
        });
        if (created.data.user) {
          const uid = created.data.user.id;
          userIdByEmail.set(email, uid);
          createdProfiles.push({
            id: uid,
            email,
            full_name: acc.fullName,
          });
        }
      })
    );

    if (createdProfiles.length > 0) {
      await admin
        .from("users")
        .upsert(createdProfiles, { onConflict: "id" });
    }
  }

  const lecturerAccount = params.demoAccounts.find((a) => a.role === "lecturer");
  const taAccount = params.demoAccounts.find((a) => a.role === "assistant");
  const volunteerAccount = params.demoAccounts.find((a) => a.role === "volunteer");
  const studentAccount = params.demoAccounts.find((a) => a.role === "student");

  const lecturerUserId =
    (lecturerAccount && userIdByEmail.get(lecturerAccount.email.trim().toLowerCase())) ??
    params.userId;
  const taUserId =
    (taAccount && userIdByEmail.get(taAccount.email.trim().toLowerCase())) ??
    params.userId;
  const volunteerUserId =
    (volunteerAccount && userIdByEmail.get(volunteerAccount.email.trim().toLowerCase())) ??
    params.userId;
  const studentUserId =
    (studentAccount &&
      userIdByEmail.get(studentAccount.email.trim().toLowerCase())) ??
    params.userId;

  const callerDemo = params.demoAccounts.find(
    (a) => a.email.trim().toLowerCase() === cleanUserEmail
  );

  // 4. Batch-insert missing courses (MA1201 owned by Lecturer; IF3120 owned by Volunteer or caller)
  const finalCalcId = calcCourseId ?? params.calcCourse.id;
  const finalCrypId = crypCourseId ?? params.crypCourse.id;
  const finalCityId = cityCourseId ?? params.cityCourse?.id ?? null;
  const courseInserts: Record<string, unknown>[] = [];

  if (!calcCourseId) {
    courseInserts.push({
      id: finalCalcId,
      course_code: params.calcCourse.courseCode,
      course_name: params.calcCourse.courseName,
      department: params.calcCourse.department || "Mathematics",
      workspace_mode: params.calcCourse.workspaceMode,
      created_by: callerDemo ? lecturerUserId : params.userId,
      invite_code_hash: params.calcCourse.inviteCode || "CALC26",
    });
  }
  if (!crypCourseId) {
    courseInserts.push({
      id: finalCrypId,
      course_code: params.crypCourse.courseCode,
      course_name: params.crypCourse.courseName,
      department: params.crypCourse.department || "Informatics",
      workspace_mode: params.crypCourse.workspaceMode,
      created_by: callerDemo ? volunteerUserId : params.userId,
      invite_code_hash: params.crypCourse.inviteCode || "CRYP26",
    });
  }

  if (!cityCourseId && params.cityCourse) {
    courseInserts.push({
      id: params.cityCourse.id,
      course_code: params.cityCourse.courseCode,
      course_name: params.cityCourse.courseName,
      department: params.cityCourse.department,
      workspace_mode: params.cityCourse.workspaceMode,
      created_by: callerDemo ? lecturerUserId : params.userId,
      invite_code_hash: params.cityCourse.inviteCode,
    });
  }

  if (courseInserts.length > 0) {
    const { error: cErr } = await admin.from("courses").insert(courseInserts);
    if (cErr) {
      throw new Error(`Failed to create demo courses: ${cErr.message}`);
    }
  }

  const callerDefaultRole: CourseRole = callerDemo?.role ?? "lecturer";

  // 5. Bulk-upsert all course_members rows across the demo courses
  const memberRows: { course_id: string; user_id: string; role: CourseRole }[] = [
    { course_id: finalCalcId, user_id: params.userId, role: callerDefaultRole },
  ];
  if (!callerDemo || callerDemo.role === "volunteer" || callerDemo.role === "student") {
    memberRows.push({
      course_id: finalCrypId,
      user_id: params.userId,
      role: callerDemo?.role ?? "lecturer",
    });
  }

  for (const acc of params.demoAccounts) {
    const uid = userIdByEmail.get(acc.email.trim().toLowerCase());
    if (!uid || uid === params.userId) continue;
    memberRows.push({
      course_id: finalCalcId,
      user_id: uid,
      role: acc.role,
    });
    if (acc.role === "volunteer" || acc.role === "student") {
      memberRows.push({
        course_id: finalCrypId,
        user_id: uid,
        role: acc.role,
      });
    }
  }

  // The smart city course has the same open roster as MA1201
  if (finalCityId) {
    memberRows.push(
      ...memberRows
        .filter((m) => m.course_id === finalCalcId)
        .map((m) => ({ ...m, course_id: finalCityId }))
    );
  }

  await admin
    .from("course_members")
    .upsert(memberRows, { onConflict: "course_id,user_id" });

  // 6. Save documents + issues + fixes concurrently via system boundary
  const docsToSeed = params.docs
    .map((d) => ({
      ...d,
      courseId:
        d.courseId === params.calcCourse.id
          ? finalCalcId
          : d.courseId === params.cityCourse?.id && finalCityId
            ? finalCityId
            : finalCrypId,
    }))
    .filter((d) => (existingDocCountByCourse.get(d.courseId) ?? 0) === 0);

  const persistedResults = await Promise.all(
    docsToSeed.map(async (entry) => {
      const uploaderId =
        callerDemo &&
        (entry.courseId === finalCalcId || entry.courseId === finalCityId)
          ? taUserId
          : callerDemo && entry.courseId === finalCrypId
            ? volunteerUserId
            : params.userId;
      const saved = await saveInspectedDocumentToSupabase({
        userId: uploaderId,
        verifiedByUserId: taUserId,
        courseId: entry.courseId,
        document: { ...entry.document, courseId: entry.courseId },
        slides: entry.slides,
        items: entry.items,
        fileBuffer: entry.fileBuffer ?? params.fileBuffer,
        contentType: params.contentType,
        client: admin,
      });
      return { ...entry, saved };
    })
  );

  // 7. Build & upload HTML5 Accessible Reader bundles ONLY for published docs + insert outputs/flags
  const outputInserts: {
    id: string;
    document_id: string;
    version_number: number;
    html_bundle_path: string;
  }[] = [];
  const reportInserts: {
    id: string;
    output_id: string | null;
    issue_id: string;
    reported_by: string;
    category: ReaderReportCategory;
    note: string;
    status: ReaderReportStatus;
  }[] = [];

  await Promise.all(
    persistedResults.map(async (res) => {
      const docId = res.saved.document.id;
      let outputId: string | null = null;

      if (res.publish) {
        outputId = randomUUID();
        const bundlePath = `${res.courseId}/${docId}/accessible-v1.html`;
        const htmlContent = buildAccessibleHtmlBundle({
          docTitle: res.saved.document.title,
          publishedVersion: 1,
          slides: res.saved.document ? res.slides : undefined,
          items: res.saved.items,
        });
        await admin.storage
          .from(EQUADOC_STORAGE_BUCKET)
          .upload(bundlePath, Buffer.from(htmlContent, "utf-8"), {
            contentType: "text/html; charset=utf-8",
            upsert: true,
          });
        outputInserts.push({
          id: outputId,
          document_id: docId,
          version_number: 1,
          html_bundle_path: bundlePath,
        });
      }

      // Attach 1 Open Student Flag on MA1201 Week 1 (flagged formula item)
      if (!res.publish && res.courseId === finalCalcId) {
        const flaggedFormula = res.saved.items.find(
          (i) => i.status === "flagged_by_student"
        );
        if (flaggedFormula) {
          reportInserts.push({
            id: randomUUID(),
            output_id: null,
            issue_id: flaggedFormula.id,
            reported_by: studentUserId,
            category: "math_readout_issue",
            note: "Screen reader pauses briefly between the integral bounds and squared term; please verify MathML grouping.",
            status: "open",
          });
        }
      }

      // Attach 1 Resolved Student Flag on MA1201 Week 2 (verified diagram alt-text)
      if (res.publish && res.courseId === finalCalcId && outputId) {
        const figureItem =
          res.saved.items.find(
            (i) => !isFormulaIssue(i.issueType) && !i.isDecorative
          ) ?? res.saved.items[0];
        if (figureItem) {
          reportInserts.push({
            id: randomUUID(),
            output_id: outputId,
            issue_id: figureItem.id,
            reported_by: studentUserId,
            category: "unclear_alt",
            note: "Could the description explicitly state the labeled coordinate values along the axes?",
            status: "resolved",
          });
        }
      }
    })
  );

  if (outputInserts.length > 0) {
    await admin.from("accessible_outputs").insert(outputInserts);
  }
  if (reportInserts.length > 0) {
    await admin.from("reader_reports").insert(reportInserts);
  }

  return {
    alreadySeeded: false,
    state: await loadSupabaseWorkspaceState(params.userId),
  };
}

export interface SupabaseCourseActor {
  courseId: string;
  workspaceMode: WorkspaceMode;
  isCreator: boolean;
  isMember: boolean;
  role: CourseRole;
}

const VALID_COURSE_ROLES = new Set<CourseRole>([
  "lecturer",
  "assistant",
  "volunteer",
  "student",
]);

function normalizeGlobalRole(value: unknown): CourseRole {
  if (typeof value === "string" && VALID_COURSE_ROLES.has(value as CourseRole)) {
    return value as CourseRole;
  }
  return "student";
}

export async function resolveSupabaseUserGlobalRole(
  userId: string,
  client?: SupabaseClient
): Promise<CourseRole> {
  const supabase = await getUserSupabaseClient(client);
  const [{ data: authData }, { data: userRow }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("users").select("email").eq("id", userId).maybeSingle(),
  ]);

  const authUser = authData?.user?.id === userId ? authData.user : null;
  const email = (authUser?.email || userRow?.email || "").trim().toLowerCase();
  const matchedDemo = DEMO_ACCOUNTS.find(
    (a) => a.email.trim().toLowerCase() === email
  );
  if (matchedDemo) return matchedDemo.role;

  return normalizeGlobalRole(authUser?.user_metadata?.role);
}

export async function resolveSupabaseCourseActor(
  userId: string,
  courseId: string,
  client?: SupabaseClient
): Promise<SupabaseCourseActor | null> {
  if (!isValidUuid(courseId)) return null;
  const supabase = await getUserSupabaseClient(client);
  const [{ data: courseRow }, { data: memberRow }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, workspace_mode, created_by")
      .eq("id", courseId)
      .maybeSingle(),
    supabase
      .from("course_members")
      .select("role")
      .eq("course_id", courseId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!courseRow) return null;

  const isCreator = String(courseRow.created_by ?? "") === userId;
  const workspaceMode: WorkspaceMode =
    courseRow.workspace_mode === "private_accommodation"
      ? "private_accommodation"
      : "classroom_official";

  if (memberRow?.role) {
    return {
      courseId: String(courseRow.id),
      workspaceMode,
      isCreator,
      isMember: true,
      role: memberRow.role as CourseRole,
    };
  }

  if (isCreator) {
    const globalRole = await resolveSupabaseUserGlobalRole(userId, supabase);
    return {
      courseId: String(courseRow.id),
      workspaceMode,
      isCreator: true,
      isMember: true,
      role: globalRole,
    };
  }

  return {
    courseId: String(courseRow.id),
    workspaceMode,
    isCreator: false,
    isMember: false,
    role: "student",
  };
}

export interface SupabasePublishResult {
  ok: boolean;
  status: 200 | 403 | 404 | 422;
  documentId: string;
  versionNumber?: number;
  publishedAt?: string;
  blockingIssueIds?: string[];
  error?: string;
  state?: ServerWorkspaceDb;
}

/**
 * Authoritative Server-Side Academic Integrity Publish Gate (SSOT ADR-004):
 * Queries PostgreSQL `documents`, `issues`, and `fixes` via user-scoped RLS
 * (never trusts client-supplied issue statuses), blocks with 422 if ANY
 * formula remains unverified or lacks valid Temml MathML, and atomically writes
 * versioned `accessible-v{N}.html` + `accessible_outputs` (`v1 -> v2 -> ...`).
 */
export async function verifyAndPublishSupabaseDocument(params: {
  userId: string;
  documentId: string;
  courseId?: string | null;
  client?: SupabaseClient;
  includeWorkspaceState?: boolean;
}): Promise<SupabasePublishResult> {
  if (!isValidUuid(params.documentId)) {
    return {
      ok: false,
      status: 404,
      documentId: params.documentId,
      error: "Invalid document identifier.",
    };
  }

  const supabase = await getUserSupabaseClient(params.client);
  const { data: docRow } = await supabase
    .from("documents")
    .select("id, course_id, title, slides_json")
    .eq("id", params.documentId)
    .maybeSingle();

  if (!docRow) {
    return {
      ok: false,
      status: 404,
      documentId: params.documentId,
      error: "Document not found or access denied.",
    };
  }

  const resolvedCourseId = String(docRow.course_id);
  const actor = await resolveSupabaseCourseActor(
    params.userId,
    resolvedCourseId,
    supabase
  );
  if (
    !actor ||
    !actor.isMember ||
    !canPublishDocument(actor.role, actor.workspaceMode)
  ) {
    return {
      ok: false,
      status: 403,
      documentId: params.documentId,
      error:
        "Publish denied: Only Lecturers and TAs can publish in Official Classrooms (Volunteers may publish in Private Study).",
    };
  }

  const [{ data: issueRows, error: issErr }, { data: latestOutputs }] =
    await Promise.all([
      supabase
        .from("issues")
        .select(
          "id, document_id, page_number, issue_type, wcag_ref, region_meta, status, fixes(*)"
        )
        .eq("document_id", params.documentId)
        .order("page_number", { ascending: true }),
      supabase
        .from("accessible_outputs")
        .select("version_number")
        .eq("document_id", params.documentId)
        .neq("html_bundle_path", "")
        .order("version_number", { ascending: false })
        .limit(1),
    ]);

  if (issErr) {
    return {
      ok: false,
      status: 403,
      documentId: params.documentId,
      error: issErr.message,
    };
  }

  const typedIssues = (issueRows ?? []) as IssueRow[];
  const blockingIssueIds: string[] = [];

  for (const row of typedIssues) {
    if (!isFormulaIssue(row.issue_type)) continue;
    const fix = unwrapSingle(row.fixes);
    const hasValidMath = Boolean(
      fix?.temml_compile_passed &&
        typeof fix.validated_mathml_or_html === "string" &&
        fix.validated_mathml_or_html.includes("<math")
    );
    if (row.status !== "verified" || !hasValidMath) {
      blockingIssueIds.push(row.id);
    }
  }

  if (blockingIssueIds.length > 0) {
    return {
      ok: false,
      status: 422,
      documentId: params.documentId,
      blockingIssueIds,
      error:
        "Publish locked: every equation must be checked and verified first.",
    };
  }

  const items = typedIssues.map((row) =>
    mapIssueRowToInspectionItem(row, new Map(), new Map())
  );

  const prevVersion = latestOutputs?.[0]?.version_number
    ? Number(latestOutputs[0].version_number)
    : 0;
  const nextVersion = prevVersion + 1;

  const htmlContent = buildAccessibleHtmlBundle({
    docTitle: String(docRow.title || "Accessible Lecture"),
    publishedVersion: nextVersion,
    slides: Array.isArray(docRow.slides_json)
      ? (docRow.slides_json as SlideDocument[])
      : [],
    items,
  });
  const bundlePath = `${resolvedCourseId}/${params.documentId}/accessible-v${nextVersion}.html`;

  const { error: uploadErr } = await supabase.storage
    .from(EQUADOC_STORAGE_BUCKET)
    .upload(bundlePath, Buffer.from(htmlContent, "utf-8"), {
      contentType: "text/html; charset=utf-8",
      upsert: true,
    });

  if (uploadErr) {
    return {
      ok: false,
      status: 403,
      documentId: params.documentId,
      error: `Failed to upload accessible HTML5 bundle: ${uploadErr.message}`,
    };
  }

  const publishedAt = new Date().toISOString();
  const { error: outputErr } = await supabase
    .from("accessible_outputs")
    .insert({
      id: randomUUID(),
      document_id: params.documentId,
      version_number: nextVersion,
      html_bundle_path: bundlePath,
      published_at: publishedAt,
    });

  if (outputErr) {
    return {
      ok: false,
      status: outputErr.code === "P0001" ? 422 : 403,
      documentId: params.documentId,
      error: outputErr.message,
    };
  }

  const { error: docUpdateErr } = await supabase
    .from("documents")
    .update({
      status: "published",
      readiness_score: 100,
      updated_at: publishedAt,
    })
    .eq("id", params.documentId);

  if (docUpdateErr) {
    return {
      ok: false,
      status: docUpdateErr.code === "P0001" ? 422 : 403,
      documentId: params.documentId,
      error: docUpdateErr.message,
    };
  }

  return {
    ok: true,
    status: 200,
    documentId: params.documentId,
    versionNumber: nextVersion,
    publishedAt,
    ...(params.includeWorkspaceState
      ? { state: await loadSupabaseWorkspaceState(params.userId, supabase) }
      : {}),
  };
}

async function listStoredFiles(
  supabase: SupabaseClient,
  folder: string
): Promise<string[]> {
  const paths: string[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.storage
      .from(EQUADOC_STORAGE_BUCKET)
      .list(folder, { limit: pageSize, offset });
    if (error) throw new Error(error.message);
    for (const entry of data ?? []) {
      const path = `${folder}/${entry.name}`;
      // Folders come back without an id
      if (entry.id) paths.push(path);
      else paths.push(...(await listStoredFiles(supabase, path)));
    }
    if (!data || data.length < pageSize) return paths;
  }
}

/**
 * Permanently deletes a deck. The row goes first: Postgres RLS decides who may delete, and
 * its cascades remove issues, fixes, versions and student reports. Stored files follow.
 */
async function deleteSupabaseDocument(
  userId: string,
  docId: string,
  supabase: SupabaseClient
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { data: docRow } = isValidUuid(docId)
    ? await supabase
        .from("documents")
        .select("id, course_id, uploaded_by")
        .eq("id", docId)
        .maybeSingle()
    : { data: null };
  if (!docRow) {
    return { ok: false, status: 404, error: "This deck no longer exists." };
  }

  const courseId = String(docRow.course_id);
  const actor = await resolveSupabaseCourseActor(userId, courseId, supabase);
  if (
    !actor?.isMember ||
    !canDeleteDocument(actor.role, actor.workspaceMode, {
      isUploader: docRow.uploaded_by === userId,
      isCourseCreator: actor.isCreator,
    })
  ) {
    return { ok: false, status: 403, error: DELETE_DENIED_MESSAGE };
  }

  const { data: removed, error: deleteErr } = await supabase
    .from("documents")
    .delete()
    .eq("id", docId)
    .select("id");
  if (deleteErr || !removed || removed.length === 0) {
    return {
      ok: false,
      status: deleteErr ? 500 : 403,
      error: deleteErr?.message ?? DELETE_DENIED_MESSAGE,
    };
  }

  try {
    const paths = await listStoredFiles(supabase, `${courseId}/${docId}`);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage
        .from(EQUADOC_STORAGE_BUCKET)
        .remove(paths.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
  } catch (err) {
    console.error(`stored files left for deleted deck ${docId}:`, err);
    return {
      ok: false,
      status: 500,
      error:
        "The deck was deleted, but some of its stored files could not be removed.",
    };
  }
  return { ok: true };
}

export async function applySupabaseWorkspaceMutation(
  userId: string,
  mutation: ServerWorkspaceMutation,
  client?: SupabaseClient
): Promise<{
  state: ServerWorkspaceDb;
  joinedCourseId?: string;
  error?: string;
  status?: number;
}> {
  const supabase = await getUserSupabaseClient(client);

  const rejectWith = async (status: number, message: string) => ({
    state: await loadSupabaseWorkspaceState(userId, supabase),
    error: message,
    status,
  });
  const rejectForbidden = (message: string) => rejectWith(403, message);

  switch (mutation.type) {
    case "reset_all": {
      const { data: deletableCourses } = await supabase
        .from("courses")
        .select("id, workspace_mode, created_by");
      const { data: myRoles } = await supabase
        .from("course_members")
        .select("course_id, role")
        .eq("user_id", userId);

      const roleByCourse = new Map<string, string>();
      for (const m of myRoles ?? []) {
        roleByCourse.set(String(m.course_id), String(m.role));
      }

      const ownedIds = (deletableCourses ?? [])
        .filter((r) => {
          const cid = String(r.id);
          const role = roleByCourse.get(cid);
          return (
            role === "lecturer" ||
            (r.workspace_mode === "private_accommodation" &&
              r.created_by === userId)
          );
        })
        .map((r) => String(r.id));

      for (const cid of ownedIds) {
        const { data: objs } = await supabase.storage
          .from(EQUADOC_STORAGE_BUCKET)
          .list(cid, { limit: 500 });
        if (objs && objs.length > 0) {
          const paths = objs.map((o) => `${cid}/${o.name}`);
          await supabase.storage.from(EQUADOC_STORAGE_BUCKET).remove(paths);
        }
        await supabase.from("courses").delete().eq("id", cid);
      }

      await supabase.from("course_members").delete().eq("user_id", userId);
      break;
    }

    case "add_or_join_course": {
      const courseId = normalizeUuidOrNew(mutation.course.id);
      const inviteCode = mutation.course.inviteCode.trim().toUpperCase();
      const actorGlobalRole = await resolveSupabaseUserGlobalRole(
        userId,
        supabase
      );

      const { data: byId } = await supabase
        .from("courses")
        .select("id")
        .eq("id", courseId)
        .maybeSingle();

      if (
        !byId &&
        !canCreateWorkspace(actorGlobalRole, mutation.course.workspaceMode)
      ) {
        return rejectForbidden(
          "Only Lecturers and TAs can create Classroom Official workspaces. Create a Private Study room instead."
        );
      }

      const { data: authRes } = await supabase.auth.getUser();
      const { data: userProfile } = await supabase
        .from("users")
        .select("id, email, full_name")
        .eq("id", userId)
        .maybeSingle();

      if (!userProfile) {
        await supabase.from("users").upsert(
          {
            id: userId,
            email: authRes?.user?.email || "member@equaldoc.example",
            full_name:
              mutation.course.coordinator ||
              String(authRes?.user?.user_metadata?.full_name || "Campus Member"),
          },
          { onConflict: "id" }
        );
      }

      if (!byId) {
        const { error: insErr } = await supabase.from("courses").insert({
          id: courseId,
          course_code: mutation.course.courseCode,
          course_name: mutation.course.courseName,
          department: mutation.course.department || "STEM",
          workspace_mode: mutation.course.workspaceMode,
          created_by: userId,
          invite_code_hash:
            inviteCode || `${mutation.course.courseCode.slice(0, 4)}26`,
        });
        if (insErr) {
          return rejectForbidden(`Failed to create course: ${insErr.message}`);
        }
      }

      const initialCreatorRole: CourseRole =
        mutation.course.workspaceMode === "private_accommodation" &&
        (actorGlobalRole === "volunteer" || actorGlobalRole === "student")
          ? actorGlobalRole
          : "lecturer";

      const { data: existingCreatorMember } = await supabase
        .from("course_members")
        .select("role")
        .eq("course_id", courseId)
        .eq("user_id", userId)
        .maybeSingle();

      if (!existingCreatorMember) {
        const { error: memErr } = await supabase.from("course_members").insert({
          course_id: courseId,
          user_id: userId,
          role: byId ? "student" : initialCreatorRole,
        });
        if (memErr) {
          if (!byId) {
            await supabase.from("courses").delete().eq("id", courseId);
          }
          return rejectForbidden(
            `Failed to enroll creator: ${memErr.message}`
          );
        }
      }
      break;
    }

    case "join_by_invite_code": {
      const cleanCode = mutation.inviteCode.trim().toUpperCase();
      const { data: joinedData, error: joinErr } = await supabase.rpc(
        "join_course_by_invite_code",
        {
          p_invite_code: cleanCode,
          p_preferred_role: mutation.role ?? "student",
        }
      );

      if (joinErr || !joinedData?.course_id) {
        const notFound =
          joinErr?.code === "P0002" ||
          joinErr?.message?.includes("No course matches");
        return rejectWith(
          notFound ? 404 : 403,
          joinErr?.message || `No course matches invite code ${cleanCode}.`
        );
      }

      return {
        state: await loadSupabaseWorkspaceState(userId, supabase),
        joinedCourseId: String(joinedData.course_id),
      };
    }

    case "update_course_meta": {
      if (!isValidUuid(mutation.courseId)) break;
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (!actor || !actor.isMember) {
        return rejectForbidden("You are not a member of this course.");
      }

      const updatePatch: Record<string, unknown> = {};
      if (mutation.patch.inviteCode !== undefined) {
        if (
          !canManageCourseMembers(actor.role, actor.workspaceMode, actor.isCreator)
        ) {
          return rejectForbidden(
            "Only Lecturers (or Private Study creators) can rotate course invite codes."
          );
        }
        updatePatch.invite_code_hash = mutation.patch.inviteCode
          .trim()
          .toUpperCase();
      }
      if (mutation.patch.workspaceMode !== undefined) {
        if (!canChangeWorkspaceMode(actor.role)) {
          return rejectForbidden(
            "Only Course Lecturers can change workspace access mode."
          );
        }
        updatePatch.workspace_mode = mutation.patch.workspaceMode;
      }
      if (Object.keys(updatePatch).length > 0) {
        const { error: upErr } = await supabase
          .from("courses")
          .update(updatePatch)
          .eq("id", mutation.courseId);
        if (upErr) {
          return rejectForbidden(upErr.message);
        }
      }
      break;
    }

    case "update_inspection_item": {
      if (!isValidUuid(mutation.itemId) || !isValidUuid(mutation.docId)) break;
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (!actor || !actor.isMember || !canReviewAndEdit(actor.role)) {
        return rejectForbidden(
          "Only Lecturers, Teaching Assistants, and Volunteers can edit or verify slides."
        );
      }

      const { data: existingIssue } = await supabase
        .from("issues")
        .select("id, issue_type, region_meta, status, fixes(*)")
        .eq("id", mutation.itemId)
        .maybeSingle();

      if (!existingIssue) break;

      const meta = {
        ...((existingIssue.region_meta as Record<string, unknown>) ?? {}),
      };
      if (mutation.patch.isDecorative !== undefined) {
        meta.is_decorative = mutation.patch.isDecorative;
      }
      if (mutation.patch.flagNote !== undefined) {
        meta.flag_note = mutation.patch.flagNote;
      } else if (mutation.patch.status === "verified") {
        delete meta.flag_note;
      }
      if (
        meta.draft_state === "pending" &&
        (mutation.patch.latexOrText !== undefined ||
          mutation.patch.isDecorative ||
          mutation.patch.status === "verified")
      ) {
        // A person settled this picture, so the background draft must not overwrite it
        meta.draft_state = "done";
      }
      if (mutation.patch.verifiedBy !== undefined) {
        meta.verified_by_name = mutation.patch.verifiedBy;
      }
      if (mutation.patch.walkthrough !== undefined) {
        meta.walkthrough = normalizeWalkthrough(mutation.patch.walkthrough);
      } else if (
        mutation.patch.latexOrText !== undefined &&
        mutation.patch.latexOrText !==
          unwrapSingle(existingIssue.fixes)?.draft_latex_or_text
      ) {
        // The steps were approved for the old equation
        const steps = normalizeWalkthrough(meta.walkthrough);
        if (steps) meta.walkthrough = { ...steps, approvedBy: null };
      }
      if (mutation.patch.chartTable !== undefined) {
        if (mutation.patch.chartTable === null) {
          delete meta.chart_table;
        } else {
          meta.chart_table = normalizeChartTable(mutation.patch.chartTable);
        }
      }

      const nextStatus: IssueStatus =
        mutation.patch.status ?? (existingIssue.status as IssueStatus);

      const { error: issueUpdErr } = await supabase
        .from("issues")
        .update({
          status: nextStatus,
          region_meta: meta,
        })
        .eq("id", mutation.itemId);

      if (issueUpdErr) {
        return rejectForbidden(issueUpdErr.message);
      }

      const fixPatch: Record<string, unknown> = {};
      if (mutation.patch.latexOrText !== undefined) {
        fixPatch.draft_latex_or_text = mutation.patch.latexOrText;
        if (isFormulaIssue(existingIssue.issue_type as IssueType)) {
          const compiled = compileLatexToMathML(mutation.patch.latexOrText, {
            displayMode: meta.display_mode !== "inline",
            annotate: true,
          });
          fixPatch.validated_mathml_or_html = compiled.mathml;
          fixPatch.temml_compile_passed = compiled.valid;
        } else {
          const normalizedTable = normalizeChartTable(meta.chart_table);
          fixPatch.validated_mathml_or_html = normalizedTable
            ? buildSemanticTableHtml(normalizedTable)
            : mutation.patch.latexOrText;
          fixPatch.temml_compile_passed = true;
        }
      }
      if (mutation.patch.chartTable !== undefined) {
        const normalizedTable = normalizeChartTable(mutation.patch.chartTable);
        if (normalizedTable) {
          fixPatch.fix_format = "semantic_table_html";
          fixPatch.validated_mathml_or_html =
            buildSemanticTableHtml(normalizedTable);
          fixPatch.temml_compile_passed = true;
        } else {
          fixPatch.fix_format = normalizeFixFormat(
            existingIssue.issue_type as IssueType
          );
          if (mutation.patch.latexOrText === undefined) {
            const existingFix = unwrapSingle(existingIssue.fixes);
            fixPatch.validated_mathml_or_html =
              existingFix?.draft_latex_or_text ?? "";
          }
        }
      }
      if (mutation.patch.temmlCompilePassed !== undefined) {
        fixPatch.temml_compile_passed = mutation.patch.temmlCompilePassed;
      }
      if (mutation.patch.status === "verified") {
        fixPatch.verified_by = userId;
        fixPatch.verified_at = new Date().toISOString();
      } else if (mutation.patch.status === "pending_review") {
        fixPatch.verified_by = null;
        fixPatch.verified_at = null;
      }

      if (Object.keys(fixPatch).length > 0) {
        const { error: fixUpdErr } = await supabase
          .from("fixes")
          .update(fixPatch)
          .eq("issue_id", mutation.itemId);
        if (fixUpdErr) {
          return rejectForbidden(fixUpdErr.message);
        }
      }

      if (mutation.patch.status === "verified") {
        await supabase
          .from("reader_reports")
          .update({ status: "resolved" })
          .eq("issue_id", mutation.itemId)
          .eq("status", "open");
      }

      // Recompute readiness_score on documents row via user-scoped RLS
      const bundle = await getSupabaseDocumentBundle(
        mutation.courseId,
        mutation.docId,
        supabase
      );
      if (bundle) {
        await supabase
          .from("documents")
          .update({
            readiness_score: bundle.document.readinessScore,
            updated_at: new Date().toISOString(),
          })
          .eq("id", mutation.docId);
      }
      break;
    }

    case "publish_document": {
      if (!isValidUuid(mutation.docId)) break;
      const pubRes = await verifyAndPublishSupabaseDocument({
        userId,
        courseId: mutation.courseId,
        documentId: mutation.docId,
        client: supabase,
        includeWorkspaceState: true,
      });
      if (!pubRes.ok) {
        return rejectWith(
          pubRes.status,
          pubRes.error || "Publish verification failed."
        );
      }
      return {
        state:
          pubRes.state ?? (await loadSupabaseWorkspaceState(userId, supabase)),
      };
    }

    case "submit_student_flag": {
      if (!isValidUuid(mutation.docId) || !isValidUuid(mutation.itemId)) break;
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (!actor || !actor.isMember || !canReadAndFlag(actor.role)) {
        return rejectForbidden("Only enrolled course members can submit flags.");
      }

      const { error: flagErr } = await supabase.rpc("submit_reader_flag", {
        p_issue_id: mutation.itemId,
        p_category: mutation.category,
        p_note: mutation.note,
      });

      if (flagErr) {
        return rejectWith(flagErr.code === "42501" ? 403 : 400, flagErr.message);
      }
      break;
    }

    case "toggle_course_flag": {
      if (!isValidUuid(mutation.flagId)) break;
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (!actor || !actor.isMember || !canResolveFlags(actor.role)) {
        return rejectForbidden(
          "Only Lecturers, Teaching Assistants, and Volunteers can resolve student flags."
        );
      }
      const { data: flagRow } = await supabase
        .from("reader_reports")
        .select("id, issue_id, status, note")
        .eq("id", mutation.flagId)
        .maybeSingle();
      if (!flagRow) break;

      const nextStatus: ReaderReportStatus =
        flagRow.status === "open" ? "resolved" : "open";
      const { error: repErr } = await supabase
        .from("reader_reports")
        .update({ status: nextStatus })
        .eq("id", mutation.flagId);
      if (repErr) {
        return rejectForbidden(repErr.message);
      }

      const { data: issueRow } = await supabase
        .from("issues")
        .select("id, document_id, region_meta")
        .eq("id", flagRow.issue_id)
        .maybeSingle();

      if (issueRow) {
        const meta = {
          ...((issueRow.region_meta as Record<string, unknown>) ?? {}),
        };
        if (nextStatus === "resolved") {
          delete meta.flag_note;
          meta.verified_by_name = mutation.resolvedBy;
          await supabase
            .from("issues")
            .update({ status: "verified", region_meta: meta })
            .eq("id", flagRow.issue_id);
          await supabase
            .from("fixes")
            .update({
              verified_by: userId,
              verified_at: new Date().toISOString(),
            })
            .eq("issue_id", flagRow.issue_id);
        } else {
          meta.flag_note = `Reopened student flag: ${flagRow.note}`;
          await supabase
            .from("issues")
            .update({ status: "flagged_by_student", region_meta: meta })
            .eq("id", flagRow.issue_id);
        }

        const docId = String(issueRow.document_id);
        const bundle = await getSupabaseDocumentBundle(
          mutation.courseId,
          docId,
          supabase
        );
        if (bundle) {
          await supabase
            .from("documents")
            .update({
              readiness_score: bundle.document.readinessScore,
              updated_at: new Date().toISOString(),
            })
            .eq("id", docId);
        }
      }
      break;
    }

    case "add_member": {
      if (!isValidUuid(mutation.courseId)) break;
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (
        !actor ||
        !actor.isMember ||
        !canManageCourseMembers(actor.role, actor.workspaceMode, actor.isCreator)
      ) {
        return rejectForbidden(
          "Only Course Lecturers (or Private Study creators) can add members."
        );
      }
      if (
        actor.role !== "lecturer" &&
        (mutation.member.role === "lecturer" ||
          mutation.member.role === "assistant")
      ) {
        return rejectForbidden(
          "Private Study creators can only invite Peer Volunteers or Student Readers."
        );
      }

      const cleanEmail = mutation.member.email.trim().toLowerCase();
      const { data: addedRes, error: addErr } = await supabase.rpc(
        "add_course_member_by_email",
        {
          p_course_id: mutation.courseId,
          p_email: cleanEmail,
          p_role: mutation.member.role,
        }
      );

      if (addErr) {
        return rejectForbidden(addErr.message);
      }

      if (!addedRes?.found) {
        return rejectWith(
          404,
          `No registered EqualDoc account matches ${cleanEmail}. Ask them to sign in at /login or join with the course invite code.`
        );
      }
      break;
    }

    case "update_member_role": {
      if (!isValidUuid(mutation.courseId) || !isValidUuid(mutation.memberId)) {
        break;
      }
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (
        !actor ||
        !actor.isMember ||
        !canManageCourseMembers(actor.role, actor.workspaceMode, actor.isCreator)
      ) {
        return rejectForbidden(
          "Only Course Lecturers (or Private Study creators) can change member roles."
        );
      }
      if (
        actor.role !== "lecturer" &&
        (mutation.role === "lecturer" || mutation.role === "assistant")
      ) {
        return rejectForbidden(
          "Private Study creators cannot assign Lecturer or TA roles."
        );
      }
      const { error: updErr } = await supabase
        .from("course_members")
        .update({ role: mutation.role })
        .eq("course_id", mutation.courseId)
        .eq("user_id", mutation.memberId);
      if (updErr) {
        return rejectForbidden(updErr.message);
      }
      break;
    }

    case "delete_document": {
      const deleted = await deleteSupabaseDocument(
        userId,
        mutation.docId,
        supabase
      );
      if (!deleted.ok) return rejectWith(deleted.status, deleted.error);
      break;
    }

    case "remove_member": {
      if (!isValidUuid(mutation.courseId) || !isValidUuid(mutation.memberId)) {
        break;
      }
      const actor = await resolveSupabaseCourseActor(
        userId,
        mutation.courseId,
        supabase
      );
      if (
        !actor ||
        !actor.isMember ||
        !canManageCourseMembers(actor.role, actor.workspaceMode, actor.isCreator)
      ) {
        return rejectForbidden(
          "Only Course Lecturers (or Private Study creators) can remove members."
        );
      }
      const { error: delErr } = await supabase
        .from("course_members")
        .delete()
        .eq("course_id", mutation.courseId)
        .eq("user_id", mutation.memberId);
      if (delErr) {
        return rejectForbidden(delErr.message);
      }
      break;
    }
  }

  return { state: await loadSupabaseWorkspaceState(userId, supabase) };
}
