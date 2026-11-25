import { randomUUID } from "node:crypto";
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
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

async function createSignedUrlMap(
  storagePaths: string[]
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(
    new Set(storagePaths.filter((p) => typeof p === "string" && p.length > 0))
  );
  const map = new Map<string, string>();
  if (uniquePaths.length === 0) return map;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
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
        ? meta.context_caption
        : `Extracted from Slide ${row.page_number}.`,
    temmlCompilePassed: fix?.temml_compile_passed ?? true,
    status: row.status,
    verifiedBy,
    flagNote: typeof meta.flag_note === "string" ? meta.flag_note : undefined,
    cropImageBase64: signedCrop ?? fallbackBase64,
    suggestedDecorative: Boolean(meta.suggested_decorative),
    isDecorative: Boolean(meta.is_decorative),
    qualityNote:
      typeof meta.quality_note === "string" ? meta.quality_note : null,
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
  };
}

function mapDocumentRowToCourseDoc(
  row: DocumentRow,
  items: readonly DocumentInspectionItem[],
  openFlagCount: number,
  userNameById: Map<string, string>
): CourseDocumentItem {
  const formulaItems = items.filter((i) => isFormulaIssue(i.issueType));
  const imageItems = items.filter(
    (i) =>
      i.issueType === "missing_alt" ||
      i.issueType === "chart_image" ||
      i.issueType === "image_only_slide"
  );
  const headingItems = items.filter((i) => i.issueType === "missing_title");

  const slidesCount = Math.max(
    1,
    row.slide_or_page_count || row.slides_json?.length || 1
  );
  const equationsTotal = formulaItems.length;
  const equationsVerified = formulaItems.filter(
    (i) => i.status === "verified"
  ).length;
  const imagesTotal = imageItems.length;
  const imagesWithAltVerified = imageItems.filter(
    (i) => i.status === "verified"
  ).length;
  const headingsTotal = slidesCount;
  const pendingHeadings = headingItems.filter(
    (i) => i.status !== "verified"
  ).length;
  const headingsVerified = Math.max(0, headingsTotal - pendingHeadings);

  const totalChecks = equationsTotal + imagesTotal + headingsTotal;
  const passedChecks =
    equationsVerified + imagesWithAltVerified + headingsVerified;
  const computedScore =
    row.status === "published"
      ? 100
      : totalChecks > 0
        ? Math.round((passedChecks / totalChecks) * 100)
        : Math.round(row.readiness_score ?? 0);

  return {
    id: row.id,
    courseId: row.course_id,
    weekLabel: row.week_label || "Week 1",
    fileName: row.file_name,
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
    rightsLabel:
      row.source_rights_attestation === "private_accommodation"
        ? "Private Study"
        : "Author Authorized",
    uploadedBy:
      (row.uploaded_by && userNameById.get(row.uploaded_by)) || "Course Staff",
    updatedAt: formatRelativeTime(row.updated_at || row.created_at),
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
  const coordinator =
    (row.created_by && userNameById.get(row.created_by)) ||
    lecturerMember?.fullName ||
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
    previewLatex = String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{3} (4 - x^2)\,dx = \frac{19}{6}`;
  }

  return {
    id: row.id,
    courseCode: row.course_code,
    shortCode: row.course_code.slice(0, 4).toUpperCase(),
    courseName: row.course_name,
    department: row.department || "STEM",
    coordinator,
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
  userId: string
): Promise<ServerWorkspaceDb> {
  const admin = createSupabaseAdminClient();

  const [{ data: memberLinks }, { data: createdCourses }] = await Promise.all([
    admin.from("course_members").select("course_id").eq("user_id", userId),
    admin.from("courses").select("id").eq("created_by", userId),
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

  const [{ data: courseRows }, { data: allMemberRows }, { data: docRows }] =
    await Promise.all([
      admin
        .from("courses")
        .select("*")
        .in("id", courseIds)
        .order("created_at", { ascending: false }),
      admin
        .from("course_members")
        .select("course_id, user_id, role, joined_at, users(id, email, full_name)")
        .in("course_id", courseIds),
      admin
        .from("documents")
        .select("*")
        .in("course_id", courseIds)
        .order("created_at", { ascending: false }),
    ]);

  const typedCourses = (courseRows ?? []) as CourseRow[];
  const typedMembers = (allMemberRows ?? []) as CourseMemberRow[];
  const typedDocs = (docRows ?? []) as DocumentRow[];
  const docIds = typedDocs.map((d) => d.id);

  let typedIssues: IssueRow[] = [];
  if (docIds.length > 0) {
    const { data: issueRows } = await admin
      .from("issues")
      .select("*, fixes(*)")
      .in("document_id", docIds)
      .order("page_number", { ascending: true });
    typedIssues = (issueRows ?? []) as IssueRow[];
  }

  const issueIds = typedIssues.map((i) => i.id);
  let typedReports: ReaderReportRow[] = [];
  if (issueIds.length > 0) {
    const { data: reportRows } = await admin
      .from("reader_reports")
      .select("*, users:reported_by(full_name)")
      .in("issue_id", issueIds)
      .order("created_at", { ascending: false });
    typedReports = (reportRows ?? []) as ReaderReportRow[];
  }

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
  if (missingUserIds.length > 0) {
    const { data: extraUsers } = await admin
      .from("users")
      .select("id, full_name")
      .in("id", missingUserIds);
    for (const u of extraUsers ?? []) {
      if (u.full_name) userNameById.set(u.id, u.full_name);
    }
  }

  // Sign crop PNG URLs from Private Bucket in one batch call
  const cropPaths: string[] = [];
  for (const issue of typedIssues) {
    const path = issue.region_meta?.crop_storage_path;
    if (typeof path === "string" && path.length > 0) {
      cropPaths.push(path);
    }
  }
  const signedUrlMap = await createSignedUrlMap(cropPaths);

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
      userNameById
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
    const email = u?.email || "member@itb.ac.id";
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

export async function getSupabaseCourseBundle(courseId: string): Promise<{
  course: CourseCardItem;
  documents: CourseDocumentItem[];
  flags: CourseFlagItem[];
  members: CourseMemberItem[];
} | null> {
  if (!isValidUuid(courseId)) return null;
  const admin = createSupabaseAdminClient();

  const { data: cRow } = await admin
    .from("courses")
    .select("*")
    .eq("id", courseId)
    .maybeSingle();
  if (!cRow) return null;

  const typedCourse = cRow as CourseRow;
  const [{ data: memberRows }, { data: docRows }] = await Promise.all([
    admin
      .from("course_members")
      .select("course_id, user_id, role, joined_at, users(id, email, full_name)")
      .eq("course_id", courseId),
    admin
      .from("documents")
      .select("*")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false }),
  ]);

  const typedMembers = (memberRows ?? []) as CourseMemberRow[];
  const typedDocs = (docRows ?? []) as DocumentRow[];
  const docIds = typedDocs.map((d) => d.id);

  let typedIssues: IssueRow[] = [];
  if (docIds.length > 0) {
    const { data: issueRows } = await admin
      .from("issues")
      .select("*, fixes(*)")
      .in("document_id", docIds)
      .order("page_number", { ascending: true });
    typedIssues = (issueRows ?? []) as IssueRow[];
  }

  const issueIds = typedIssues.map((i) => i.id);
  let typedReports: ReaderReportRow[] = [];
  if (issueIds.length > 0) {
    const { data: reportRows } = await admin
      .from("reader_reports")
      .select("*, users:reported_by(full_name)")
      .in("issue_id", issueIds)
      .order("created_at", { ascending: false });
    typedReports = (reportRows ?? []) as ReaderReportRow[];
  }

  const userNameById = new Map<string, string>();
  for (const m of typedMembers) {
    const u = unwrapSingle(m.users);
    if (u?.full_name) userNameById.set(m.user_id, u.full_name);
  }
  const missingIds = [
    typedCourse.created_by,
    ...typedDocs.map((d) => d.uploaded_by),
  ].filter((id): id is string => Boolean(id && !userNameById.has(id)));

  if (missingIds.length > 0) {
    const { data: extra } = await admin
      .from("users")
      .select("id, full_name")
      .in("id", missingIds);
    for (const u of extra ?? []) {
      if (u.full_name) userNameById.set(u.id, u.full_name);
    }
  }

  const signedUrlMap = await createSignedUrlMap(
    typedIssues
      .map((i) => i.region_meta?.crop_storage_path)
      .filter((p): p is string => typeof p === "string")
  );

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
      userNameById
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
      email: u?.email || "member@itb.ac.id",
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
  docId: string
): Promise<{
  document: CourseDocumentItem;
  items: DocumentInspectionItem[];
  slides: SlideDocument[];
} | null> {
  if (!isValidUuid(docId)) return null;
  const admin = createSupabaseAdminClient();

  const { data: dRow } = await admin
    .from("documents")
    .select("*")
    .eq("id", docId)
    .maybeSingle();
  if (!dRow) return null;

  const typedDoc = dRow as DocumentRow;
  const [{ data: issueRows }, { data: memberRows }] = await Promise.all([
    admin
      .from("issues")
      .select("*, fixes(*)")
      .eq("document_id", docId)
      .order("page_number", { ascending: true }),
    admin
      .from("course_members")
      .select("user_id, users(full_name)")
      .eq("course_id", typedDoc.course_id),
  ]);

  const typedIssues = (issueRows ?? []) as IssueRow[];
  const issueIds = typedIssues.map((i) => i.id);

  let openFlagCount = 0;
  if (issueIds.length > 0) {
    const { count } = await admin
      .from("reader_reports")
      .select("id", { count: "exact", head: true })
      .in("issue_id", issueIds)
      .eq("status", "open");
    openFlagCount = count ?? 0;
  }

  const userNameById = new Map<string, string>();
  for (const m of memberRows ?? []) {
    const u = unwrapSingle(
      m.users as unknown as { full_name: string } | { full_name: string }[] | null
    );
    if (u?.full_name) userNameById.set(String(m.user_id), u.full_name);
  }
  if (typedDoc.uploaded_by && !userNameById.has(typedDoc.uploaded_by)) {
    const { data: uRow } = await admin
      .from("users")
      .select("full_name")
      .eq("id", typedDoc.uploaded_by)
      .maybeSingle();
    if (uRow?.full_name) userNameById.set(typedDoc.uploaded_by, uRow.full_name);
  }

  const signedUrlMap = await createSignedUrlMap(
    typedIssues
      .map((i) => i.region_meta?.crop_storage_path)
      .filter((p): p is string => typeof p === "string")
  );

  const items = typedIssues.map((row) =>
    mapIssueRowToInspectionItem(row, signedUrlMap, userNameById)
  );
  const document = mapDocumentRowToCourseDoc(
    { ...typedDoc, course_id: courseId || typedDoc.course_id },
    items,
    openFlagCount,
    userNameById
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
  contentType?: string;
}): Promise<{
  document: CourseDocumentItem;
  items: DocumentInspectionItem[];
}> {
  const admin = createSupabaseAdminClient();
  const docId = normalizeUuidOrNew(params.document.id);
  const courseId = normalizeUuidOrNew(params.courseId);

  // Verify course exists in Postgres
  const { data: existingCourse } = await admin
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .maybeSingle();

  if (!existingCourse) {
    throw new Error(
      `Course ${courseId} does not exist in Supabase courses table yet.`
    );
  }

  // Count existing docs in this course for sequential Week label
  const { count: existingDocsCount } = await admin
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);

  const weekLabel = `Week ${(existingDocsCount ?? 0) + 1}`;
  const safeFileName = params.document.fileName.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const deckStoragePath = `${courseId}/${docId}/${safeFileName}`;

  if (params.fileBuffer && params.fileBuffer.byteLength > 0) {
    await admin.storage
      .from(EQUADOC_STORAGE_BUCKET)
      .upload(deckStoragePath, params.fileBuffer, {
        contentType:
          params.contentType ||
          (params.document.fileType === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
        upsert: true,
      });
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
        const { error: upErr } = await admin.storage
          .from(EQUADOC_STORAGE_BUCKET)
          .upload(cropPath, buf, { contentType: mime, upsert: true });
        if (!upErr) {
          cropPathByElement.set(item.id, cropPath);
        }
      })
    );
  }

  const signedMap = await createSignedUrlMap(Array.from(cropPathByElement.values()));
  for (const [path, url] of signedMap.entries()) {
    signedCropUrlByPath.set(path, url);
  }

  const attestation =
    params.document.rightsLabel === "Private Study"
      ? "private_accommodation"
      : "author_authorized";

  const { error: docErr } = await admin.from("documents").insert({
    id: docId,
    course_id: courseId,
    uploaded_by: params.userId,
    week_label: weekLabel,
    title: params.document.title,
    file_name: params.document.fileName,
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
        slide_title: item.slideTitle,
        context_caption: item.contextCaption,
        extraction_origin: item.extractionOrigin,
        crop_storage_path: cropPath,
        suggested_decorative: item.suggestedDecorative ?? false,
        is_decorative: item.isDecorative ?? false,
        quality_note: item.qualityNote ?? null,
        confidence_score: item.confidenceScore ?? null,
        needs_manual_edit: item.needsManualEdit ?? false,
        display_mode: item.displayMode ?? "block",
        is_inline: item.isInline ?? false,
        complexity: item.complexity ?? "expression",
        paragraph_id: item.paragraphId ?? null,
        retried_via_worker: item.retriedViaWorker ?? false,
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

    fixInserts.push({
      id: randomUUID(),
      issue_id: issueUuid,
      fix_format: normalizeFixFormat(item.issueType),
      extraction_origin: normalizeExtractionOrigin(item.extractionOrigin),
      draft_latex_or_text: item.latexOrText,
      validated_mathml_or_html: isFormula
        ? compiledMath?.mathml ?? ""
        : item.latexOrText,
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
    const { error: issErr } = await admin.from("issues").insert(issueInserts);
    if (issErr) {
      throw new Error(`Failed to insert issues into Supabase: ${issErr.message}`);
    }
    const { error: fixErr } = await admin.from("fixes").insert(fixInserts);
    if (fixErr) {
      throw new Error(`Failed to insert fixes into Supabase: ${fixErr.message}`);
    }
  }

  return {
    document: {
      ...params.document,
      id: docId,
      courseId,
      weekLabel,
      updatedAt: "Just inspected",
    },
    items: persistedItems,
  };
}

function buildAccessibleHtmlBundle(params: {
  docTitle: string;
  items: readonly DocumentInspectionItem[];
}): string {
  const sections = params.items
    .filter((i) => !i.isDecorative)
    .map((item) => {
      const heading = `<h2>Slide ${item.slideNumber}: ${item.slideTitle}</h2>`;
      if (isFormulaIssue(item.issueType)) {
        const compiled = compileLatexToMathML(item.latexOrText, {
          displayMode: true,
          annotate: true,
        });
        return `<section>${heading}<p>${item.contextCaption}</p><div class="math-block">${compiled.mathml || `<code>${item.latexOrText}</code>`}</div></section>`;
      }
      if (item.issueType === "missing_title") {
        return `<section>${heading}<p>${item.latexOrText}</p></section>`;
      }
      return `<section>${heading}<figure><figcaption>${item.latexOrText}</figcaption></figure></section>`;
    })
    .join("\n");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>${params.docTitle} — Equadoc Accessible Edition</title></head><body><main><h1>${params.docTitle}</h1>${sections}</main></body></html>`;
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
}

/**
 * High-speed batched demo workspace seeder for Supabase PostgreSQL & Storage.
 * Creates/reuses courses, resolves all 4 demo collaborators in parallel,
 * inserts documents + items + HTML5 outputs concurrently, attributes student
 * flags to the real Student Reader persona ID, and reloads workspace state once.
 */
export async function seedFullDemoWorkspaceInSupabase(params: {
  userId: string;
  userEmail: string;
  userFullName: string;
  demoAccounts: readonly DemoAccountSeedInput[];
  calcCourse: CourseCardItem;
  crypCourse: CourseCardItem;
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

  // 2. Check existing workspace snapshot once to avoid duplicate seeding
  const { data: memberLinks } = await admin
    .from("course_members")
    .select("course_id, courses(id, course_code)")
    .eq("user_id", params.userId);

  let calcCourseId: string | null = null;
  let crypCourseId: string | null = null;
  for (const link of memberLinks ?? []) {
    const c = unwrapSingle(
      (link as { courses?: { id: string; course_code: string } | { id: string; course_code: string }[] | null })
        .courses
    );
    if (c?.course_code === "MA1201") calcCourseId = c.id;
    if (c?.course_code === "IF3120") crypCourseId = c.id;
  }

  const candidateCourseIds = [calcCourseId, crypCourseId].filter(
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
    (existingDocCountByCourse.get(crypCourseId) ?? 0) > 0
  ) {
    return {
      alreadySeeded: true,
      state: await loadSupabaseWorkspaceState(params.userId),
    };
  }

  // 3. Batch-insert missing courses (MA1201 Official + IF3120 Private)
  const finalCalcId = calcCourseId ?? params.calcCourse.id;
  const finalCrypId = crypCourseId ?? params.crypCourse.id;
  const courseInserts: Record<string, unknown>[] = [];

  if (!calcCourseId) {
    courseInserts.push({
      id: finalCalcId,
      course_code: params.calcCourse.courseCode,
      course_name: params.calcCourse.courseName,
      department: params.calcCourse.department || "Mathematics",
      workspace_mode: params.calcCourse.workspaceMode,
      created_by: params.userId,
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
      created_by: params.userId,
      invite_code_hash: params.crypCourse.inviteCode || "CRYP26",
    });
  }

  if (courseInserts.length > 0) {
    const { error: cErr } = await admin.from("courses").insert(courseInserts);
    if (cErr) {
      throw new Error(`Failed to create demo courses: ${cErr.message}`);
    }
  }

  // 4. Resolve or provision all 4 demo accounts concurrently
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

  const taAccount = params.demoAccounts.find((a) => a.role === "assistant");
  const studentAccount = params.demoAccounts.find((a) => a.role === "student");
  const taUserId =
    (taAccount && userIdByEmail.get(taAccount.email.trim().toLowerCase())) ??
    params.userId;
  const studentUserId =
    (studentAccount &&
      userIdByEmail.get(studentAccount.email.trim().toLowerCase())) ??
    params.userId;

  // 5. Bulk-upsert all course_members rows across both courses
  const memberRows: { course_id: string; user_id: string; role: CourseRole }[] = [
    { course_id: finalCalcId, user_id: params.userId, role: "lecturer" },
    { course_id: finalCrypId, user_id: params.userId, role: "lecturer" },
  ];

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

  await admin
    .from("course_members")
    .upsert(memberRows, { onConflict: "course_id,user_id" });

  // 6. Save documents + issues + fixes concurrently for missing courses
  const docsToSeed = params.docs
    .map((d) => ({
      ...d,
      courseId: d.courseId === params.calcCourse.id ? finalCalcId : finalCrypId,
    }))
    .filter((d) => (existingDocCountByCourse.get(d.courseId) ?? 0) === 0);

  const persistedResults = await Promise.all(
    docsToSeed.map(async (entry) => {
      const saved = await saveInspectedDocumentToSupabase({
        userId: params.userId,
        verifiedByUserId: taUserId,
        courseId: entry.courseId,
        document: { ...entry.document, courseId: entry.courseId },
        slides: entry.slides,
        items: entry.items,
        fileBuffer: params.fileBuffer,
        contentType: params.contentType,
      });
      return { ...entry, saved };
    })
  );

  // 7. Build & upload HTML5 Accessible Reader bundles concurrently & insert outputs + flags
  const outputInserts: {
    id: string;
    document_id: string;
    version_number: number;
    html_bundle_path: string;
  }[] = [];
  const reportInserts: {
    id: string;
    output_id: string;
    issue_id: string;
    reported_by: string;
    category: ReaderReportCategory;
    note: string;
    status: ReaderReportStatus;
  }[] = [];

  await Promise.all(
    persistedResults.map(async (res) => {
      const docId = res.saved.document.id;
      const outputId = randomUUID();
      let bundlePath = "";

      if (res.publish) {
        bundlePath = `${res.courseId}/${docId}/accessible-v1.html`;
        const htmlContent = buildAccessibleHtmlBundle({
          docTitle: res.saved.document.title,
          items: res.saved.items,
        });
        await admin.storage
          .from(EQUADOC_STORAGE_BUCKET)
          .upload(bundlePath, Buffer.from(htmlContent, "utf-8"), {
            contentType: "text/html; charset=utf-8",
            upsert: true,
          });
      }

      outputInserts.push({
        id: outputId,
        document_id: docId,
        version_number: 1,
        html_bundle_path: bundlePath,
      });

      // Attach 1 Open Student Flag on MA1201 Week 1 (flagged formula item)
      if (!res.publish && res.courseId === finalCalcId) {
        const flaggedFormula =
          res.saved.items.find((i) => i.status === "flagged_by_student") ??
          res.saved.items.find((i) => isFormulaIssue(i.issueType));
        if (flaggedFormula) {
          reportInserts.push({
            id: randomUUID(),
            output_id: outputId,
            issue_id: flaggedFormula.id,
            reported_by: studentUserId,
            category: "math_readout_issue",
            note: "Screen reader pauses briefly between the integral bounds and squared term; please verify MathML grouping.",
            status: "open",
          });
        }
      }

      // Attach 1 Resolved Student Flag on MA1201 Week 2 (verified diagram alt-text)
      if (res.publish && res.courseId === finalCalcId) {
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

export async function applySupabaseWorkspaceMutation(
  userId: string,
  mutation: ServerWorkspaceMutation
): Promise<{
  state: ServerWorkspaceDb;
  joinedCourseId?: string;
  error?: string;
}> {
  const admin = createSupabaseAdminClient();

  switch (mutation.type) {
    case "reset_all": {
      const { data: owned } = await admin
        .from("courses")
        .select("id")
        .eq("created_by", userId);
      const ownedIds = (owned ?? []).map((r) => String(r.id));

      for (const cid of ownedIds) {
        const { data: objs } = await admin.storage
          .from(EQUADOC_STORAGE_BUCKET)
          .list(cid, { limit: 500 });
        if (objs && objs.length > 0) {
          const paths = objs.map((o) => `${cid}/${o.name}`);
          await admin.storage.from(EQUADOC_STORAGE_BUCKET).remove(paths);
        }
      }

      if (ownedIds.length > 0) {
        await admin.from("courses").delete().in("id", ownedIds);
      }
      await admin.from("course_members").delete().eq("user_id", userId);
      break;
    }

    case "add_or_join_course": {
      const courseId = normalizeUuidOrNew(mutation.course.id);
      const inviteCode = mutation.course.inviteCode.trim().toUpperCase();

      const { data: byId } = await admin
        .from("courses")
        .select("id")
        .eq("id", courseId)
        .maybeSingle();

      const { data: userProfile } = await admin
        .from("users")
        .select("id, email, full_name")
        .eq("id", userId)
        .maybeSingle();

      if (!userProfile) {
        await admin.from("users").upsert(
          {
            id: userId,
            email: "member@itb.ac.id",
            full_name: mutation.course.coordinator || "Campus Member",
          },
          { onConflict: "id" }
        );
      }

      if (!byId) {
        const { error: insErr } = await admin.from("courses").insert({
          id: courseId,
          course_code: mutation.course.courseCode,
          course_name: mutation.course.courseName,
          department: mutation.course.department || "STEM",
          workspace_mode: mutation.course.workspaceMode,
          created_by: userId,
          invite_code_hash: inviteCode || `${mutation.course.courseCode.slice(0, 4)}26`,
        });
        if (insErr) {
          throw new Error(`Failed to create course: ${insErr.message}`);
        }
      }

      await admin.from("course_members").upsert(
        {
          course_id: courseId,
          user_id: userId,
          role: byId ? "student" : "lecturer",
        },
        { onConflict: "course_id,user_id" }
      );
      break;
    }

    case "join_by_invite_code": {
      const cleanCode = mutation.inviteCode.trim().toUpperCase();
      const { data: match } = await admin
        .from("courses")
        .select("id")
        .ilike("invite_code_hash", cleanCode)
        .limit(1)
        .maybeSingle();

      if (!match) {
        return {
          state: await loadSupabaseWorkspaceState(userId),
          error: `No course matches invite code ${cleanCode}.`,
        };
      }

      await admin.from("course_members").upsert(
        {
          course_id: String(match.id),
          user_id: userId,
          role: mutation.role ?? "student",
        },
        { onConflict: "course_id,user_id" }
      );

      return {
        state: await loadSupabaseWorkspaceState(userId),
        joinedCourseId: String(match.id),
      };
    }

    case "update_course_meta": {
      if (!isValidUuid(mutation.courseId)) break;
      const updatePatch: Record<string, unknown> = {};
      if (mutation.patch.inviteCode !== undefined) {
        updatePatch.invite_code_hash = mutation.patch.inviteCode.trim().toUpperCase();
      }
      if (mutation.patch.workspaceMode !== undefined) {
        updatePatch.workspace_mode = mutation.patch.workspaceMode;
      }
      if (Object.keys(updatePatch).length > 0) {
        await admin
          .from("courses")
          .update(updatePatch)
          .eq("id", mutation.courseId);
      }
      break;
    }

    case "update_inspection_item": {
      if (!isValidUuid(mutation.itemId) || !isValidUuid(mutation.docId)) break;

      const { data: existingIssue } = await admin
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
      if (mutation.patch.verifiedBy !== undefined) {
        meta.verified_by_name = mutation.patch.verifiedBy;
      }

      const nextStatus: IssueStatus =
        mutation.patch.status ?? (existingIssue.status as IssueStatus);

      await admin
        .from("issues")
        .update({
          status: nextStatus,
          region_meta: meta,
        })
        .eq("id", mutation.itemId);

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
          fixPatch.validated_mathml_or_html = mutation.patch.latexOrText;
          fixPatch.temml_compile_passed = true;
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
        await admin
          .from("fixes")
          .update(fixPatch)
          .eq("issue_id", mutation.itemId);
      }

      if (mutation.patch.status === "verified") {
        await admin
          .from("reader_reports")
          .update({ status: "resolved" })
          .eq("issue_id", mutation.itemId)
          .eq("status", "open");
      }

      // Recompute readiness_score on documents row
      const bundle = await getSupabaseDocumentBundle(
        mutation.courseId,
        mutation.docId
      );
      if (bundle) {
        await admin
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

      const bundle = await getSupabaseDocumentBundle(
        mutation.courseId,
        mutation.docId
      );
      if (!bundle) break;

      const { count: existingOutputs } = await admin
        .from("accessible_outputs")
        .select("id", { count: "exact", head: true })
        .eq("document_id", mutation.docId);

      const nextVersion = (existingOutputs ?? 0) + 1;
      const htmlContent = buildAccessibleHtmlBundle({
        docTitle: bundle.document.title,
        items: bundle.items,
      });
      const bundlePath = `${bundle.document.courseId}/${mutation.docId}/accessible-v${nextVersion}.html`;

      await admin.storage
        .from(EQUADOC_STORAGE_BUCKET)
        .upload(bundlePath, Buffer.from(htmlContent, "utf-8"), {
          contentType: "text/html; charset=utf-8",
          upsert: true,
        });

      await admin.from("accessible_outputs").insert({
        id: randomUUID(),
        document_id: mutation.docId,
        version_number: nextVersion,
        html_bundle_path: bundlePath,
      });

      await admin
        .from("documents")
        .update({
          status: "published",
          readiness_score: 100,
          updated_at: new Date().toISOString(),
        })
        .eq("id", mutation.docId);

      // Sync non-verified items in Postgres on publish
      await admin
        .from("issues")
        .update({ status: "verified" })
        .eq("document_id", mutation.docId)
        .neq("status", "verified");

      const itemIds = bundle.items.map((i) => i.id);
      if (itemIds.length > 0) {
        await admin
          .from("fixes")
          .update({
            verified_by: userId,
            verified_at: new Date().toISOString(),
          })
          .in("issue_id", itemIds)
          .is("verified_by", null);
      }
      break;
    }

    case "submit_student_flag": {
      if (!isValidUuid(mutation.docId) || !isValidUuid(mutation.itemId)) break;

      const { data: issueRow } = await admin
        .from("issues")
        .select("id, region_meta")
        .eq("id", mutation.itemId)
        .maybeSingle();

      if (!issueRow) break;

      const { data: latestOutput } = await admin
        .from("accessible_outputs")
        .select("id")
        .eq("document_id", mutation.docId)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      let outputId = latestOutput?.id ? String(latestOutput.id) : null;
      if (!outputId) {
        outputId = randomUUID();
        await admin.from("accessible_outputs").insert({
          id: outputId,
          document_id: mutation.docId,
          version_number: 1,
          html_bundle_path: "",
        });
      }

      await admin.from("reader_reports").insert({
        id: randomUUID(),
        output_id: outputId,
        issue_id: mutation.itemId,
        reported_by: userId,
        category: mutation.category,
        note: mutation.note,
        status: "open",
      });

      const meta = {
        ...((issueRow.region_meta as Record<string, unknown>) ?? {}),
        flag_note: `Student flag (${mutation.reportedBy} • ${mutation.categoryLabel}): ${mutation.note}`,
      };
      await admin
        .from("issues")
        .update({
          status: "flagged_by_student",
          region_meta: meta,
        })
        .eq("id", mutation.itemId);
      break;
    }

    case "toggle_course_flag": {
      if (!isValidUuid(mutation.flagId)) break;
      const { data: flagRow } = await admin
        .from("reader_reports")
        .select("id, issue_id, status, note")
        .eq("id", mutation.flagId)
        .maybeSingle();
      if (!flagRow) break;

      const nextStatus: ReaderReportStatus =
        flagRow.status === "open" ? "resolved" : "open";
      await admin
        .from("reader_reports")
        .update({ status: nextStatus })
        .eq("id", mutation.flagId);

      const { data: issueRow } = await admin
        .from("issues")
        .select("id, region_meta")
        .eq("id", flagRow.issue_id)
        .maybeSingle();

      if (issueRow) {
        const meta = {
          ...((issueRow.region_meta as Record<string, unknown>) ?? {}),
        };
        if (nextStatus === "resolved") {
          delete meta.flag_note;
          meta.verified_by_name = mutation.resolvedBy;
          await admin
            .from("issues")
            .update({ status: "verified", region_meta: meta })
            .eq("id", flagRow.issue_id);
          await admin
            .from("fixes")
            .update({
              verified_by: userId,
              verified_at: new Date().toISOString(),
            })
            .eq("issue_id", flagRow.issue_id);
        } else {
          meta.flag_note = `Reopened student flag: ${flagRow.note}`;
          await admin
            .from("issues")
            .update({ status: "flagged_by_student", region_meta: meta })
            .eq("id", flagRow.issue_id);
        }
      }
      break;
    }

    case "add_member": {
      if (!isValidUuid(mutation.courseId)) break;
      const cleanEmail = mutation.member.email.trim().toLowerCase();
      let targetUserId: string | null = null;

      const { data: existingUser } = await admin
        .from("users")
        .select("id")
        .ilike("email", cleanEmail)
        .limit(1)
        .maybeSingle();

      if (existingUser) {
        targetUserId = String(existingUser.id);
      } else {
        const created = await admin.auth.admin.createUser({
          email: cleanEmail,
          password: `EquadocInvite-${randomUUID().slice(0, 8)}!`,
          email_confirm: true,
          user_metadata: {
            full_name: mutation.member.fullName,
            role: mutation.member.role,
          },
        });
        if (created.data.user) {
          targetUserId = created.data.user.id;
          await admin.from("users").upsert(
            {
              id: targetUserId,
              email: cleanEmail,
              full_name: mutation.member.fullName,
            },
            { onConflict: "id" }
          );
        }
      }

      if (targetUserId) {
        await admin.from("course_members").upsert(
          {
            course_id: mutation.courseId,
            user_id: targetUserId,
            role: mutation.member.role,
          },
          { onConflict: "course_id,user_id" }
        );
      }
      break;
    }

    case "update_member_role": {
      if (!isValidUuid(mutation.courseId) || !isValidUuid(mutation.memberId)) {
        break;
      }
      await admin
        .from("course_members")
        .update({ role: mutation.role })
        .eq("course_id", mutation.courseId)
        .eq("user_id", mutation.memberId);
      break;
    }

    case "remove_member": {
      if (!isValidUuid(mutation.courseId) || !isValidUuid(mutation.memberId)) {
        break;
      }
      await admin
        .from("course_members")
        .delete()
        .eq("course_id", mutation.courseId)
        .eq("user_id", mutation.memberId);
      break;
    }
  }

  return { state: await loadSupabaseWorkspaceState(userId) };
}
