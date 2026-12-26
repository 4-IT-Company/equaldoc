import fs from "node:fs";
import { cleanMathCaption } from "@/lib/inline-math";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { DEMO_ROLE_COOKIE_NAME } from "@/lib/demo-auth";
import {
  canChangeWorkspaceMode,
  canCreateWorkspace,
  canDeleteDocument,
  DELETE_DENIED_MESSAGE,
  canManageCourseMembers,
  canPublishDocument,
  canResolveFlags,
  canReviewAndEdit,
} from "@/lib/rbac";
import {
  COURSE_DOCUMENTS,
  findKnownCourseOrNull,
  findKnownDocumentOrNull,
  getCourseById,
  getDocumentById,
  getDocumentInspectionItems,
  getDocumentsByCourseId,
  getFlagsByCourseId,
  getMembersByCourseId,
  getRolePermissionSummary,
  type CourseCardItem,
  type CourseDocumentItem,
  type CourseFlagItem,
  type CourseMemberItem,
  type DocumentInspectionItem,
} from "@/lib/mock-data";
import { normalizeChartTable } from "@/lib/semantic-html";
import {
  checkTotalsFromStats,
  computeReadiness,
  parseChecks,
} from "@/lib/readiness";
import { sanitizeQualityNote } from "@/lib/quality-notes";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  applySupabaseWorkspaceMutation,
  getSupabaseCourseBundle,
  getSupabaseDocumentBundle,
  isValidUuid,
  loadSupabaseWorkspaceState,
  saveInspectedDocumentToSupabase,
  verifyAndPublishSupabaseDocument,
} from "@/lib/supabase/workspace-repo";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { IssueDraft, InspectionResult, SlideDocument } from "@/types/worker";
import {
  isFormulaIssue,
  type CourseRole,
  type ReaderReportCategory,
} from "@/types/database";

export interface ServerWorkspaceDb {
  customCourses: CourseCardItem[];
  courseOverrides: Record<string, Partial<CourseCardItem>>;
  customDocuments: CourseDocumentItem[];
  documentOverrides: Record<string, Partial<CourseDocumentItem>>;
  slidesByDocId: Record<string, SlideDocument[]>;
  itemsByDocId: Record<string, DocumentInspectionItem[]>;
  flagsByCourseId: Record<string, CourseFlagItem[]>;
  membersByCourseId: Record<string, CourseMemberItem[]>;
}

const EMPTY_DB: ServerWorkspaceDb = {
  customCourses: [],
  courseOverrides: {},
  customDocuments: [],
  documentOverrides: {},
  slidesByDocId: {},
  itemsByDocId: {},
  flagsByCourseId: {},
  membersByCourseId: {},
};

function getDbFilePath(): string {
  return path.join(process.cwd(), ".data", "equadoc-db.json");
}

export function readServerDb(): ServerWorkspaceDb {
  const filePath = getDbFilePath();
  if (!fs.existsSync(filePath)) {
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
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ServerWorkspaceDb>;
    return {
      customCourses: Array.isArray(parsed.customCourses)
        ? parsed.customCourses
        : [],
      courseOverrides: parsed.courseOverrides ?? {},
      customDocuments: Array.isArray(parsed.customDocuments)
        ? parsed.customDocuments
        : [],
      documentOverrides: parsed.documentOverrides ?? {},
      slidesByDocId: parsed.slidesByDocId ?? {},
      itemsByDocId: parsed.itemsByDocId ?? {},
      flagsByCourseId: parsed.flagsByCourseId ?? {},
      membersByCourseId: parsed.membersByCourseId ?? {},
    };
  } catch {
    return { ...EMPTY_DB };
  }
}

export function writeServerDb(next: ServerWorkspaceDb): void {
  const filePath = getDbFilePath();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf-8");
  fs.renameSync(tmpPath, filePath);
}

/* ─────────────────────────── Server Read Helpers ─────────────────────────── */

/*
 * Request-scoped memoization (React `cache`). One page render calls several of
 * the helpers below (generateMetadata, course, documents, members, flags...),
 * which all read the same course or document bundle. Each bundle is now fetched
 * once per request instead of once per helper. Outside a React render (route
 * handlers) `cache` is a pass-through, so mutations always read fresh data.
 */
const cachedCourseBundle = cache((courseId: string) =>
  getSupabaseCourseBundle(courseId)
);
const cachedDocumentBundle = cache((docId: string) =>
  getSupabaseDocumentBundle("", docId)
);
const readServerDbForRequest = cache(readServerDb);

async function documentBundleFor(courseId: string, docId: string) {
  const bundle = await cachedDocumentBundle(docId);
  if (!bundle || !courseId || bundle.document.courseId === courseId) {
    return bundle;
  }
  return { ...bundle, document: { ...bundle.document, courseId } };
}

export async function findServerCourseOrNull(
  courseId: string
): Promise<CourseCardItem | null> {
  if (isSupabaseServerConfigured()) {
    const bundle = await cachedCourseBundle(courseId);
    if (bundle) return bundle.course;
    if (isValidUuid(courseId)) return null;
    // Allow static public showcase slugs (e.g. calc-2) while rejecting unknown paths.
    return findKnownCourseOrNull(courseId);
  }
  const db = readServerDbForRequest();
  const custom = db.customCourses.find((c) => c.id === courseId);
  const base = custom ?? findKnownCourseOrNull(courseId);
  if (!base) return null;
  const override = db.courseOverrides[courseId];
  return override ? { ...base, ...override } : base;
}

export async function getServerCourseById(
  courseId: string
): Promise<CourseCardItem> {
  if (isSupabaseServerConfigured()) {
    const bundle = await cachedCourseBundle(courseId);
    if (bundle) return bundle.course;
  }
  const db = readServerDbForRequest();
  const custom = db.customCourses.find((c) => c.id === courseId);
  const base = custom ?? getCourseById(courseId);
  const override = db.courseOverrides[courseId];
  return override ? { ...base, ...override } : base;
}

export async function getServerDocumentsByCourseId(
  courseId: string
): Promise<CourseDocumentItem[]> {
  if (isSupabaseServerConfigured()) {
    const bundle = await cachedCourseBundle(courseId);
    if (bundle) return bundle.documents;
  }
  const db = readServerDbForRequest();
  const custom = db.customDocuments.filter((d) => d.courseId === courseId);
  const isWorkspaceCourse = db.customCourses.some((c) => c.id === courseId);
  const combined = isWorkspaceCourse
    ? custom
    : [...custom, ...getDocumentsByCourseId(courseId)];
  const seen = new Set<string>();
  const result: CourseDocumentItem[] = [];
  for (const doc of combined) {
    if (seen.has(doc.id)) continue;
    seen.add(doc.id);
    const override = db.documentOverrides[doc.id];
    result.push(override ? { ...doc, ...override } : doc);
  }
  return result;
}

export async function findServerDocumentOrNull(
  courseId: string,
  docId: string
): Promise<CourseDocumentItem | null> {
  if (isSupabaseServerConfigured()) {
    const bundle = await documentBundleFor(courseId, docId);
    if (bundle) return bundle.document;
    if (isValidUuid(docId) || isValidUuid(courseId)) return null;
    return findKnownDocumentOrNull(courseId, docId);
  }
  const db = readServerDbForRequest();
  const custom = db.customDocuments.find((d) => d.id === docId);
  const base = custom ?? findKnownDocumentOrNull(courseId, docId);
  if (!base) return null;
  const override = db.documentOverrides[docId];
  const merged = override ? { ...base, ...override } : base;
  return merged.courseId === courseId ? merged : { ...merged, courseId };
}

export async function getServerDocumentById(
  courseId: string,
  docId: string
): Promise<CourseDocumentItem> {
  if (isSupabaseServerConfigured()) {
    const bundle = await documentBundleFor(courseId, docId);
    if (bundle) return bundle.document;
  }
  const db = readServerDbForRequest();
  const custom = db.customDocuments.find((d) => d.id === docId);
  const base = custom ?? getDocumentById(courseId, docId);
  const override = db.documentOverrides[docId];
  const merged = override ? { ...base, ...override } : base;
  return merged.courseId === courseId ? merged : { ...merged, courseId };
}

export async function getServerInspectionItems(
  docId: string
): Promise<DocumentInspectionItem[]> {
  if (isSupabaseServerConfigured()) {
    const bundle = await documentBundleFor("", docId);
    if (bundle) return bundle.items;
  }
  const db = readServerDbForRequest();
  if (db.itemsByDocId[docId]) {
    return db.itemsByDocId[docId];
  }
  return [...getDocumentInspectionItems(docId)];
}

export async function getServerSlidesByDocId(
  docId: string
): Promise<SlideDocument[]> {
  if (isSupabaseServerConfigured()) {
    const bundle = await documentBundleFor("", docId);
    if (bundle) return bundle.slides;
  }
  const db = readServerDbForRequest();
  return db.slidesByDocId[docId] ?? [];
}

export async function getServerFlagsByCourseId(
  courseId: string
): Promise<CourseFlagItem[]> {
  if (isSupabaseServerConfigured()) {
    const bundle = await cachedCourseBundle(courseId);
    if (bundle) return bundle.flags;
  }
  const db = readServerDbForRequest();
  if (db.flagsByCourseId[courseId]) {
    return db.flagsByCourseId[courseId];
  }
  if (db.customCourses.some((c) => c.id === courseId)) {
    return [];
  }
  return [...getFlagsByCourseId(courseId)];
}

export async function getServerMembersByCourseId(
  courseId: string
): Promise<CourseMemberItem[]> {
  if (isSupabaseServerConfigured()) {
    const bundle = await cachedCourseBundle(courseId);
    if (bundle) return bundle.members;
  }
  const db = readServerDbForRequest();
  if (db.membersByCourseId[courseId]) {
    return db.membersByCourseId[courseId];
  }
  const customCourse = db.customCourses.find((c) => c.id === courseId);
  if (customCourse) {
    const initials =
      customCourse.coordinator
        .replace(/^(Dr\.|Prof\.|Ir\.)\s*/i, "")
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? "")
        .join("") || "CR";
    return [
      {
        id: `member-owner-${courseId}`,
        courseId,
        fullName: customCourse.coordinator,
        email: "coordinator@equaldoc.example",
        initials,
        role: "lecturer",
        permissionSummary: getRolePermissionSummary("lecturer"),
        contributionStat: "Course coordinator",
        joinedAt: "Just created",
      },
    ];
  }
  return [...getMembersByCourseId(courseId)];
}

export async function getServerWorkspaceSnapshot(
  userId?: string | null,
  client?: SupabaseClient
): Promise<ServerWorkspaceDb> {
  if (isSupabaseServerConfigured() && userId) {
    return loadSupabaseWorkspaceState(userId, client);
  }
  return readServerDb();
}

/* ─────────────────────────── Worker Result Mapping ─────────────────────────── */

export function mapWorkerIssueToItem(params: {
  documentId: string;
  issue: IssueDraft;
  slidesByIndex: Map<number, SlideDocument>;
  validatedLatex?: string;
  temmlCompilePassed: boolean;
  needsManualEdit: boolean;
  retriedViaWorker: boolean;
}): DocumentInspectionItem {
  const {
    documentId,
    issue,
    slidesByIndex,
    validatedLatex,
    temmlCompilePassed,
    needsManualEdit,
    retriedViaWorker,
  } = params;
  const slide = slidesByIndex.get(issue.page_number);
  const slideTitle =
    slide?.title_text ||
    slide?.title_candidate ||
    issue.draft_heading ||
    cleanMathCaption(issue.context_text ?? "").slice(0, 72) ||
    `Slide ${issue.page_number}`;

  const rawChartTable = issue.region_meta.chart_table;
  const chartTableNote =
    rawChartTable &&
    typeof rawChartTable === "object" &&
    "note" in rawChartTable &&
    typeof rawChartTable.note === "string" &&
    rawChartTable.note.trim().length > 0
      ? rawChartTable.note.trim()
      : null;
  const rawOcrText =
    typeof issue.region_meta.ocr_text === "string" &&
    issue.region_meta.ocr_text.trim().length > 0
      ? issue.region_meta.ocr_text.trim()
      : null;
  const ocrTextBlocks = Array.isArray(issue.region_meta.ocr_text_blocks)
    ? issue.region_meta.ocr_text_blocks.filter(
        (
          b
        ): b is {
          type: "heading" | "paragraph" | "list_item" | "formula";
          text: string;
        } =>
          Boolean(b) &&
          typeof b === "object" &&
          typeof b.text === "string" &&
          b.text.trim().length > 0 &&
          (b.type === "heading" ||
            b.type === "paragraph" ||
            b.type === "list_item" ||
            b.type === "formula")
      )
    : undefined;
  const longDescription = Array.isArray(issue.region_meta.long_description)
    ? issue.region_meta.long_description
        .map((line) => String(line ?? "").trim())
        .filter((line) => line.length > 0)
    : undefined;
  const validFigureKinds = new Set([
    "diagram",
    "chart",
    "photo",
    "qr_code",
    "formula",
    "table",
    "decorative",
    "other",
  ]);
  const figureKind =
    typeof issue.region_meta.figure_kind === "string" &&
    validFigureKinds.has(issue.region_meta.figure_kind)
      ? (issue.region_meta.figure_kind as NonNullable<
          DocumentInspectionItem["figureKind"]
        >)
      : null;
  const diagnosticTier: "corrupted" | "needs_fix" | null =
    issue.diagnostic_status === "corrupted" ||
    issue.region_meta.diagnostic_tier === "corrupted"
      ? "corrupted"
      : issue.diagnostic_status === "needs_fix" ||
          issue.region_meta.diagnostic_tier === "needs_fix"
        ? "needs_fix"
        : null;
  const suggestedDecorative =
    Boolean(issue.suggested_decorative) || figureKind === "decorative";

  const draftPending = Boolean(issue.region_meta.draft_pending);

  let latexOrText = "";
  if (draftPending) {
    latexOrText = ""; // filled in by the background drafts; never a placeholder to verify
  } else if (isFormulaIssue(issue.issue_type)) {
    latexOrText = validatedLatex ?? issue.draft_latex ?? "";
  } else if (issue.issue_type === "missing_title") {
    latexOrText =
      issue.draft_heading || slide?.title_candidate || `Slide ${issue.page_number} Title`;
  } else if (issue.issue_type === "image_only_slide") {
    latexOrText =
      rawOcrText ||
      issue.draft_alt_text ||
      `Scanned page on Slide ${issue.page_number} awaiting review.`;
  } else {
    latexOrText =
      issue.draft_alt_text ||
      (suggestedDecorative
        ? "Repeated decorative graphic or slide template element."
        : `Technical visual on Slide ${issue.page_number} awaiting description.`);
  }

  const contextCaption =
    cleanMathCaption(issue.context_text ?? "", {
      elementId: issue.element_id,
      latex: issue.draft_latex,
    }) ||
    (issue.issue_type === "image_only_slide" && issue.draft_alt_text
      ? issue.draft_alt_text
      : null) ||
    (issue.quality_note
      ? `Worker diagnostic: ${issue.quality_note}`
      : `Extracted from Slide ${issue.page_number} (${issue.extraction_origin}).`);

  return {
    id: `${documentId}-${issue.element_id}`,
    workerElementId: issue.element_id,
    originalElementId: `${documentId}-${issue.element_id}`,
    documentId,
    slideNumber: issue.page_number,
    slideTitle,
    issueType: issue.issue_type,
    wcagRef: issue.wcag_ref,
    extractionOrigin: issue.extraction_origin,
    latexOrText,
    contextCaption,
    temmlCompilePassed,
    status: "pending_review",
    cropImageBase64: issue.crop_image_base64 ?? null,
    imageSha256: issue.image_sha256 ?? null,
    suggestedDecorative,
    isDecorative: false,
    qualityNote: sanitizeQualityNote(issue.quality_note),
    confidenceScore: issue.confidence_score,
    needsManualEdit,
    displayMode: issue.region_meta.display_mode,
    isInline: issue.region_meta.is_inline,
    complexity: issue.region_meta.complexity,
    paragraphId: issue.region_meta.paragraph_id,
    retriedViaWorker,
    corruptedGlyphs: Array.isArray(issue.region_meta.corrupted_glyphs)
      ? issue.region_meta.corrupted_glyphs.map((g) => String(g))
      : undefined,
    rawTextPreview:
      typeof issue.region_meta.raw_text_preview === "string"
        ? issue.region_meta.raw_text_preview
        : null,
    sourceLatex: issue.issue_type === "formula_omml" ? issue.draft_latex : null,
    diagnosticTier,
    chartTable: normalizeChartTable(issue.region_meta.chart_table),
    chartTableNote,
    figureKind,
    longDescription:
      longDescription && longDescription.length > 0 ? longDescription : undefined,
    ocrText: rawOcrText,
    ocrTextBlocks:
      ocrTextBlocks && ocrTextBlocks.length > 0 ? ocrTextBlocks : undefined,
    occurrences:
      typeof issue.region_meta.occurrences === "number"
        ? issue.region_meta.occurrences
        : undefined,
    otherSlides: Array.isArray(issue.region_meta.other_slides)
      ? issue.region_meta.other_slides
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n))
      : undefined,
    mergedBlocks:
      typeof issue.region_meta.merged_blocks === "number"
        ? issue.region_meta.merged_blocks
        : undefined,
    checks: parseChecks(issue.region_meta.checks),
    draftState: draftPending ? "pending" : null,
  };
}

export async function buildDocumentFromWorkerInspection(params: {
  courseId: string;
  documentId: string;
  title: string;
  fileName: string;
  fileType: "pptx" | "pdf";
  uploaderName: string;
  workspaceMode: "classroom_official" | "private_accommodation";
  inspection: InspectionResult;
  items: DocumentInspectionItem[];
}): Promise<CourseDocumentItem> {
  const {
    courseId,
    documentId,
    title,
    fileName,
    fileType,
    uploaderName,
    workspaceMode,
    inspection,
    items,
  } = params;

  const totals = checkTotalsFromStats(inspection.stats, inspection.total_slides);
  const equationsTotal = totals.equations;
  const imagesTotal = totals.images;
  const headingsTotal = totals.titles;
  const draftsPending = items.filter((i) => i.draftState === "pending").length;
  const existingCount = (await getServerDocumentsByCourseId(courseId)).length;
  const {
    readinessScore: computedReadiness,
    equationsVerified: equationsVerifiedCount,
    imagesWithAltVerified,
    headingsVerified,
  } = computeReadiness(totals, items);

  return {
    id: documentId,
    courseId,
    weekLabel: `Week ${existingCount + 1}`,
    fileName,
    title,
    fileType,
    slideCount: inspection.total_slides,
    equationsTotal,
    equationsVerified: equationsVerifiedCount,
    imagesTotal,
    imagesWithAltVerified,
    headingsTotal,
    headingsVerified,
    imageOnlySlides: inspection.stats.image_only_slides,
    openFlags: 0,
    readinessScore: Math.max(0, Math.min(100, computedReadiness)),
    status: "reviewing",
    rightsLabel:
      workspaceMode === "private_accommodation"
        ? "Private Study"
        : "Author Authorized",
    uploadedBy: uploaderName,
    updatedAt: "Just now",
    ...(draftsPending > 0
      ? { imageDrafts: { total: draftsPending, done: 0, failed: 0 } }
      : {}),
  };
}

export async function saveInspectedDocumentToServerDb(params: {
  courseId: string;
  document: CourseDocumentItem;
  slides: SlideDocument[];
  items: DocumentInspectionItem[];
  userId?: string | null;
  fileBuffer?: Buffer;
  existingStoragePath?: string;
  contentType?: string;
  client?: SupabaseClient;
}): Promise<{
  document: CourseDocumentItem;
  items: DocumentInspectionItem[];
}> {
  if (isSupabaseServerConfigured()) {
    if (!params.userId) {
      throw new Error(
        "Authenticated user ID is required to save documents in Supabase mode."
      );
    }
    return saveInspectedDocumentToSupabase({
      userId: params.userId,
      courseId: params.courseId,
      document: params.document,
      slides: params.slides,
      items: params.items,
      fileBuffer: params.fileBuffer,
      existingStoragePath: params.existingStoragePath,
      contentType: params.contentType,
      client: params.client,
    });
  }

  const db = readServerDb();
  const next: ServerWorkspaceDb = {
    ...db,
    customDocuments: [
      params.document,
      ...db.customDocuments.filter((d) => d.id !== params.document.id),
    ],
    slidesByDocId: {
      ...db.slidesByDocId,
      [params.document.id]: params.slides,
    },
    itemsByDocId: {
      ...db.itemsByDocId,
      [params.document.id]: params.items,
    },
  };
  writeServerDb(next);
  return { document: params.document, items: params.items };
}

/* ─────────────────────────── Server Mutations ─────────────────────────── */

export type ServerWorkspaceMutation =
  | { type: "add_or_join_course"; course: CourseCardItem }
  | { type: "join_by_invite_code"; inviteCode: string; role?: CourseRole }
  | {
      type: "update_course_meta";
      courseId: string;
      patch: Partial<Pick<CourseCardItem, "inviteCode" | "workspaceMode">>;
    }
  | {
      type: "update_inspection_item";
      courseId: string;
      docId: string;
      itemId: string;
      patch: Partial<DocumentInspectionItem>;
    }
  | { type: "publish_document"; courseId: string; docId: string }
  | { type: "delete_document"; courseId: string; docId: string }
  | {
      type: "submit_student_flag";
      courseId: string;
      docId: string;
      itemId: string;
      category: ReaderReportCategory;
      categoryLabel: string;
      note: string;
      reportedBy: string;
    }
  | {
      type: "toggle_course_flag";
      courseId: string;
      flagId: string;
      resolvedBy: string;
    }
  | { type: "add_member"; courseId: string; member: CourseMemberItem }
  | {
      type: "update_member_role";
      courseId: string;
      memberId: string;
      role: CourseRole;
    }
  | { type: "remove_member"; courseId: string; memberId: string }
  | { type: "reset_all" };

const VALID_COOKIE_ROLES = new Set<CourseRole>([
  "lecturer",
  "assistant",
  "volunteer",
  "student",
]);

/**
 * Reads the demo role cookie strictly for offline JSON fallback mode (when
 * Supabase Auth is unconfigured). Ignored when live Supabase Auth is active.
 */
export function resolveRequestFallbackRole(request: Request): CourseRole {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${DEMO_ROLE_COOKIE_NAME}=([^;]+)`)
  );
  if (!match) return "assistant";
  try {
    const decoded = decodeURIComponent(match[1].trim());
    return VALID_COOKIE_ROLES.has(decoded as CourseRole)
      ? (decoded as CourseRole)
      : "assistant";
  } catch {
    return "assistant";
  }
}

export async function getServerCourseContextForDocument(
  documentId: string
): Promise<{ courseId: string; workspaceMode: "classroom_official" | "private_accommodation" } | null> {
  const db = readServerDb();
  const doc =
    db.customDocuments.find((d) => d.id === documentId) ??
    COURSE_DOCUMENTS.find((d) => d.id === documentId);
  if (!doc) return null;
  const course = await getServerCourseById(doc.courseId);
  return { courseId: course.id, workspaceMode: course.workspaceMode };
}

export async function verifyAndPublishServerDocument(params: {
  documentId: string;
  userId?: string | null;
  fallbackRole?: CourseRole;
  client?: SupabaseClient;
  includeWorkspaceState?: boolean;
}): Promise<{
  ok: boolean;
  status: 200 | 403 | 404 | 422;
  documentId: string;
  versionNumber?: number;
  publishedAt?: string;
  blockingIssueIds?: string[];
  error?: string;
  state?: ServerWorkspaceDb;
}> {
  if (isSupabaseServerConfigured() && params.userId) {
    const supabase = params.client ?? (await createSupabaseServerClient());
    return verifyAndPublishSupabaseDocument({
      userId: params.userId,
      documentId: params.documentId,
      client: supabase,
      includeWorkspaceState: params.includeWorkspaceState,
    });
  }

  const fallbackRole = params.fallbackRole ?? "assistant";
  const ctx = await getServerCourseContextForDocument(params.documentId);
  if (!ctx) {
    return {
      ok: false,
      status: 404,
      documentId: params.documentId,
      error: "Document not found.",
    };
  }
  if (!canPublishDocument(fallbackRole, ctx.workspaceMode)) {
    return {
      ok: false,
      status: 403,
      documentId: params.documentId,
      error:
        "Publish denied: Only Lecturers and TAs can publish in Official Classrooms (Volunteers may publish in Private Study).",
    };
  }

  const db = readServerDb();
  const serverItems =
    db.itemsByDocId[params.documentId] ??
    [...getDocumentInspectionItems(params.documentId)];

  const blocking = serverItems.filter(
    (item) =>
      isFormulaIssue(item.issueType) &&
      (item.status !== "verified" || item.temmlCompilePassed === false)
  );
  if (blocking.length > 0) {
    return {
      ok: false,
      status: 422,
      documentId: params.documentId,
      blockingIssueIds: blocking.map((i) => i.id),
      error:
        "Publish locked: Every mathematical equation must pass validation and be individually verified first.",
    };
  }

  const currentDoc = await getServerDocumentById(ctx.courseId, params.documentId);
  const nextVersion = (currentDoc.publishedVersion ?? 0) + 1;
  const publishedAt = new Date().toISOString();

  const next: ServerWorkspaceDb = {
    ...db,
    documentOverrides: {
      ...db.documentOverrides,
      [params.documentId]: {
        ...(db.documentOverrides[params.documentId] ?? {}),
        status: "published",
        publishedVersion: nextVersion,
        readinessScore: 100,
        equationsVerified: currentDoc.equationsTotal,
        updatedAt: "Just published",
      },
    },
  };
  writeServerDb(next);

  return {
    ok: true,
    status: 200,
    documentId: params.documentId,
    versionNumber: nextVersion,
    publishedAt,
    ...(params.includeWorkspaceState ? { state: next } : {}),
  };
}

export async function applyServerWorkspaceMutation(
  mutation: ServerWorkspaceMutation,
  userId?: string | null,
  fallbackActorRole: CourseRole = "assistant",
  client?: SupabaseClient
): Promise<{
  state: ServerWorkspaceDb;
  joinedCourseId?: string;
  error?: string;
  status?: number;
}> {
  if (isSupabaseServerConfigured() && userId) {
    return applySupabaseWorkspaceMutation(userId, mutation, client);
  }

  if (mutation.type === "reset_all") {
    writeServerDb({ ...EMPTY_DB });
    return { state: { ...EMPTY_DB } };
  }

  const db = readServerDb();
  let next: ServerWorkspaceDb = { ...db };

  switch (mutation.type) {
    case "add_or_join_course": {
      if (!canCreateWorkspace(fallbackActorRole, mutation.course.workspaceMode)) {
        return {
          state: db,
          error:
            "Only Lecturers and TAs can create Classroom Official workspaces. Create a Private Study room instead.",
          status: 403,
        };
      }
      const exists = db.customCourses.some((c) => c.id === mutation.course.id);
      if (!exists) {
        next = {
          ...db,
          customCourses: [mutation.course, ...db.customCourses],
        };
      }
      break;
    }

    case "join_by_invite_code": {
      const cleanCode = mutation.inviteCode.trim().toUpperCase();
      const found = db.customCourses.find(
        (c) => c.inviteCode.toUpperCase() === cleanCode
      );
      if (!found) {
        return {
          state: db,
          error: `No course matches invite code ${cleanCode}.`,
          status: 404,
        };
      }
      writeServerDb(db);
      return { state: db, joinedCourseId: found.id };
    }

    case "update_course_meta": {
      const targetCourse = await getServerCourseById(mutation.courseId);
      const isCreator =
        !userId ||
        !targetCourse.createdBy ||
        targetCourse.createdBy === userId;
      if (
        mutation.patch.workspaceMode !== undefined &&
        !canChangeWorkspaceMode(fallbackActorRole)
      ) {
        return {
          state: db,
          error: "Only Course Lecturers can change workspace access mode.",
          status: 403,
        };
      }
      if (
        mutation.patch.inviteCode !== undefined &&
        !canManageCourseMembers(
          fallbackActorRole,
          targetCourse.workspaceMode,
          isCreator
        )
      ) {
        return {
          state: db,
          error:
            "Only Lecturers (or Private Study creators) can rotate course invite codes.",
          status: 403,
        };
      }
      next = {
        ...db,
        courseOverrides: {
          ...db.courseOverrides,
          [mutation.courseId]: {
            ...(db.courseOverrides[mutation.courseId] ?? {}),
            ...mutation.patch,
          },
        },
      };
      break;
    }

    case "update_inspection_item": {
      if (!canReviewAndEdit(fallbackActorRole)) {
        return {
          state: db,
          error:
            "Only Lecturers, Teaching Assistants, and Volunteers can edit or verify slides.",
          status: 403,
        };
      }
      const currentItems = await getServerInspectionItems(mutation.docId);
      const nextItems = currentItems.map((item) =>
        item.id === mutation.itemId ? { ...item, ...mutation.patch } : item
      );

      const currentDoc = await getServerDocumentById(
        mutation.courseId,
        mutation.docId
      );
      // Recomputed from the totals and the items still unverified (lib/readiness.ts),
      // so an item that settles several checks (a repeated logo, a scanned page) counts fully.
      const {
        readinessScore,
        equationsVerified,
        imagesWithAltVerified,
        headingsVerified,
      } = computeReadiness(
        {
          equations: currentDoc.equationsTotal,
          images: currentDoc.imagesTotal,
          titles: currentDoc.headingsTotal,
        },
        nextItems
      );

      let nextFlagsByCourse = db.flagsByCourseId;
      let openFlags = currentDoc.openFlags;

      if (mutation.patch.status === "verified") {
        const existingFlags = await getServerFlagsByCourseId(mutation.courseId);
        const hasOpen = existingFlags.some(
          (f) => f.issueId === mutation.itemId && f.status === "open"
        );
        if (hasOpen) {
          const updatedFlags = existingFlags.map((f) =>
            f.issueId === mutation.itemId && f.status === "open"
              ? {
                  ...f,
                  status: "resolved" as const,
                  resolvedBy: mutation.patch.verifiedBy ?? "Teaching Assistant",
                  resolutionNote:
                    "Verified in Side-by-Side Review and synced to Accessible HTML5 Reader.",
                }
              : f
          );
          nextFlagsByCourse = {
            ...db.flagsByCourseId,
            [mutation.courseId]: updatedFlags,
          };
          openFlags = updatedFlags.filter(
            (f) => f.documentId === mutation.docId && f.status === "open"
          ).length;
        }
      }

      next = {
        ...db,
        itemsByDocId: {
          ...db.itemsByDocId,
          [mutation.docId]: nextItems,
        },
        documentOverrides: {
          ...db.documentOverrides,
          [mutation.docId]: {
            ...(db.documentOverrides[mutation.docId] ?? {}),
            equationsVerified,
            imagesWithAltVerified,
            headingsVerified,
            readinessScore,
            openFlags,
            updatedAt: "Just now",
          },
        },
        flagsByCourseId: nextFlagsByCourse,
      };
      break;
    }

    case "publish_document": {
      const pubRes = await verifyAndPublishServerDocument({
        documentId: mutation.docId,
        userId,
        fallbackRole: fallbackActorRole,
        includeWorkspaceState: true,
      });
      if (!pubRes.ok) {
        return {
          state: db,
          error: pubRes.error || "Publish verification failed.",
          status: pubRes.status,
        };
      }
      return { state: pubRes.state ?? readServerDb() };
    }

    case "submit_student_flag": {
      const currentDoc = await getServerDocumentById(
        mutation.courseId,
        mutation.docId
      );
      const currentItems = await getServerInspectionItems(mutation.docId);
      const targetItem = currentItems.find((i) => i.id === mutation.itemId);
      if (!targetItem) break;

      const formattedNote = `Student flag (${mutation.reportedBy} • ${mutation.categoryLabel}): ${mutation.note}`;
      const nextItems = currentItems.map((entry) =>
        entry.id === mutation.itemId
          ? {
              ...entry,
              status: "flagged_by_student" as const,
              flagNote: formattedNote,
            }
          : entry
      );

      const existingFlags = await getServerFlagsByCourseId(mutation.courseId);
      const wcagRef: "1.1.1" | "1.3.1" | "1.3.2" =
        mutation.category === "math_readout_issue"
          ? "1.3.1"
          : mutation.category === "unclear_alt"
            ? "1.1.1"
            : "1.3.2";

      const newFlag: CourseFlagItem = {
        id: randomUUID(),
        courseId: mutation.courseId,
        documentId: mutation.docId,
        docWeekLabel: currentDoc.weekLabel,
        docTitle: currentDoc.title,
        issueId: targetItem.id,
        slideNumber: targetItem.slideNumber,
        slideTitle: targetItem.slideTitle,
        category: mutation.category,
        wcagRef,
        isFormula: isFormulaIssue(targetItem.issueType),
        latexOrText: targetItem.latexOrText,
        studentNote: mutation.note,
        reportedBy: mutation.reportedBy,
        reportedAt: "Just now",
        status: "open",
      };

      const nextFlags = [newFlag, ...existingFlags];
      const docOpenFlags = nextFlags.filter(
        (f) => f.documentId === mutation.docId && f.status === "open"
      ).length;

      next = {
        ...db,
        itemsByDocId: {
          ...db.itemsByDocId,
          [mutation.docId]: nextItems,
        },
        flagsByCourseId: {
          ...db.flagsByCourseId,
          [mutation.courseId]: nextFlags,
        },
        documentOverrides: {
          ...db.documentOverrides,
          [mutation.docId]: {
            ...(db.documentOverrides[mutation.docId] ?? {}),
            openFlags: docOpenFlags,
          },
        },
      };
      break;
    }

    case "toggle_course_flag": {
      if (!canResolveFlags(fallbackActorRole)) {
        return {
          state: db,
          error:
            "Only Lecturers, Teaching Assistants, and Volunteers can resolve student flags.",
          status: 403,
        };
      }
      const existingFlags = await getServerFlagsByCourseId(mutation.courseId);
      const target = existingFlags.find((f) => f.id === mutation.flagId);
      if (!target) break;

      const nextStatus: "open" | "resolved" =
        target.status === "open" ? "resolved" : "open";

      const nextFlags = existingFlags.map((flag) =>
        flag.id === mutation.flagId
          ? {
              ...flag,
              status: nextStatus,
              resolvedBy:
                nextStatus === "resolved" ? mutation.resolvedBy : undefined,
              resolutionNote:
                nextStatus === "resolved"
                  ? "Verified in triage queue and synced to Accessible HTML5 Reader."
                  : undefined,
            }
          : flag
      );

      const docItems = await getServerInspectionItems(target.documentId);
      const nextDocItems = docItems.map((entry) => {
        if (entry.id !== target.issueId) return entry;
        if (nextStatus === "resolved") {
          return {
            ...entry,
            status: "verified" as const,
            verifiedBy: mutation.resolvedBy,
            flagNote: undefined,
          };
        }
        return {
          ...entry,
          status: "flagged_by_student" as const,
          flagNote: `Student flag (${target.reportedBy}): ${target.studentNote}`,
        };
      });

      const docOpenFlags = nextFlags.filter(
        (f) => f.documentId === target.documentId && f.status === "open"
      ).length;

      next = {
        ...db,
        flagsByCourseId: {
          ...db.flagsByCourseId,
          [mutation.courseId]: nextFlags,
        },
        itemsByDocId: {
          ...db.itemsByDocId,
          [target.documentId]: nextDocItems,
        },
        documentOverrides: {
          ...db.documentOverrides,
          [target.documentId]: {
            ...(db.documentOverrides[target.documentId] ?? {}),
            openFlags: docOpenFlags,
          },
        },
      };
      break;
    }

    case "add_member": {
      const targetCourse = await getServerCourseById(mutation.courseId);
      const isCreator =
        !userId ||
        !targetCourse.createdBy ||
        targetCourse.createdBy === userId;
      if (
        !canManageCourseMembers(
          fallbackActorRole,
          targetCourse.workspaceMode,
          isCreator
        )
      ) {
        return {
          state: db,
          error:
            "Only Course Lecturers (or Private Study creators) can add members.",
          status: 403,
        };
      }
      if (
        fallbackActorRole !== "lecturer" &&
        (mutation.member.role === "lecturer" ||
          mutation.member.role === "assistant")
      ) {
        return {
          state: db,
          error:
            "Private Study creators can only invite Peer Volunteers or Student Readers.",
          status: 403,
        };
      }
      const existing = await getServerMembersByCourseId(mutation.courseId);
      next = {
        ...db,
        membersByCourseId: {
          ...db.membersByCourseId,
          [mutation.courseId]: [mutation.member, ...existing],
        },
      };
      break;
    }

    case "update_member_role": {
      const targetCourse = await getServerCourseById(mutation.courseId);
      const isCreator =
        !userId ||
        !targetCourse.createdBy ||
        targetCourse.createdBy === userId;
      if (
        !canManageCourseMembers(
          fallbackActorRole,
          targetCourse.workspaceMode,
          isCreator
        )
      ) {
        return {
          state: db,
          error:
            "Only Course Lecturers (or Private Study creators) can change member roles.",
          status: 403,
        };
      }
      if (
        fallbackActorRole !== "lecturer" &&
        (mutation.role === "lecturer" || mutation.role === "assistant")
      ) {
        return {
          state: db,
          error: "Private Study creators cannot assign Lecturer or TA roles.",
          status: 403,
        };
      }
      const existing = await getServerMembersByCourseId(mutation.courseId);
      next = {
        ...db,
        membersByCourseId: {
          ...db.membersByCourseId,
          [mutation.courseId]: existing.map((m) =>
            m.id === mutation.memberId
              ? {
                  ...m,
                  role: mutation.role,
                  permissionSummary: getRolePermissionSummary(mutation.role),
                }
              : m
          ),
        },
      };
      break;
    }

    case "delete_document": {
      const targetCourse = await getServerCourseById(mutation.courseId);
      if (
        !canDeleteDocument(fallbackActorRole, targetCourse.workspaceMode, {
          isUploader: true,
          isCourseCreator: true,
        })
      ) {
        return { state: db, error: DELETE_DENIED_MESSAGE, status: 403 };
      }
      const { docId } = mutation;
      next = {
        ...db,
        customDocuments: db.customDocuments.filter((d) => d.id !== docId),
        itemsByDocId: Object.fromEntries(
          Object.entries(db.itemsByDocId).filter(([id]) => id !== docId)
        ),
        slidesByDocId: Object.fromEntries(
          Object.entries(db.slidesByDocId).filter(([id]) => id !== docId)
        ),
        flagsByCourseId: Object.fromEntries(
          Object.entries(db.flagsByCourseId).map(([id, flags]) => [
            id,
            flags.filter((f) => f.documentId !== docId),
          ])
        ),
      };
      break;
    }

    case "remove_member": {
      const targetCourse = await getServerCourseById(mutation.courseId);
      const isCreator =
        !userId ||
        !targetCourse.createdBy ||
        targetCourse.createdBy === userId;
      if (
        !canManageCourseMembers(
          fallbackActorRole,
          targetCourse.workspaceMode,
          isCreator
        )
      ) {
        return {
          state: db,
          error:
            "Only Course Lecturers (or Private Study creators) can remove members.",
          status: 403,
        };
      }
      const existing = await getServerMembersByCourseId(mutation.courseId);
      next = {
        ...db,
        membersByCourseId: {
          ...db.membersByCourseId,
          [mutation.courseId]: existing.filter((m) => m.id !== mutation.memberId),
        },
      };
      break;
    }
  }

  writeServerDb(next);
  return { state: next };
}

export function getSeededDocumentCount(): number {
  return COURSE_DOCUMENTS.length;
}

/**
 * Deterministic 1-PPTX fallback mirroring synthetic_stem_demo.pptx
 * (10 slides, 11 OpenXML <m:oMath> formulas, 2 STEM figures, 1 native table).
 * Used ONLY when FastAPI port 8000 is offline AND the caller opts into
 * allowOfflineFallback (e.g. 1-click "+ Add Sample Deck (1 .pptx)").
 */
export function buildFallbackSamplePptxInspection(
  documentId: string
): InspectionResult {
  const formulas: Array<{
    slide: number;
    title: string;
    id: string;
    latex: string;
    context: string;
    displayMode?: "block" | "inline";
  }> = [
    {
      slide: 2,
      title: "Definite Integral & Fundamental Theorem of Calculus",
      id: "s2-omml-1",
      latex: String.raw`\int_{a}^{b} f(x)\,dx = F(b) - F(a)`,
      context: "Fundamental Theorem of Calculus Part II evaluated on [a, b].",
    },
    {
      slide: 2,
      title: "Definite Integral & Fundamental Theorem of Calculus",
      id: "s2-omml-2",
      latex: String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{2} (4 - x^2)\,dx = \frac{19}{6}`,
      context: "Piecewise definite integral example from Week 1 lecture.",
    },
    {
      slide: 3,
      title: "Integration by Substitution & Change of Bounds",
      id: "s3-omml-1",
      latex: String.raw`\int_{a}^{b} f(g(x)) g'(x)\,dx = \int_{g(a)}^{g(b)} f(u)\,du`,
      context: "Change of variables transforming integration bounds.",
    },
    {
      slide: 4,
      title: "Polar Coordinates & Area Sector Formula",
      id: "s4-omml-1",
      latex: String.raw`A = \frac{1}{2} \int_{\alpha}^{\beta} r(\theta)^2\,d\theta`,
      context: "Polar area swept between rays theta = alpha and theta = beta.",
    },
    {
      slide: 4,
      title: "Polar Coordinates & Area Sector Formula",
      id: "s4-omml-2",
      latex: String.raw`r(\theta) = 2(1 + \cos\theta)`,
      context: "Cardioid curve parameter in polar coordinates.",
      displayMode: "inline",
    },
    {
      slide: 5,
      title: "Improper Integrals & Convergence Criterion",
      id: "s5-omml-1",
      latex: String.raw`\int_{1}^{\infty} \frac{1}{x^p}\,dx = \lim_{t \to \infty} \int_{1}^{t} x^{-p}\,dx`,
      context: "p-integral convergence test for p > 1.",
    },
    {
      slide: 6,
      title: "Taylor Series Expansion Around x = a",
      id: "s6-omml-1",
      latex: String.raw`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(a)}{n!}(x - a)^n`,
      context: "General Taylor series representation.",
    },
    {
      slide: 6,
      title: "Taylor Series Expansion Around x = a",
      id: "s6-omml-2",
      latex: String.raw`e^x = \sum_{n=0}^{\infty} \frac{x^n}{n!}`,
      context: "Maclaurin series for the exponential function.",
      displayMode: "inline",
    },
    {
      slide: 7,
      title: "RSA Modular Exponentiation & Euler Totient",
      id: "s7-omml-1",
      latex: String.raw`c \equiv m^e \pmod{n}, \quad m \equiv c^d \pmod{n}`,
      context: "RSA encryption and decryption congruence relations.",
    },
    {
      slide: 7,
      title: "RSA Modular Exponentiation & Euler Totient",
      id: "s7-omml-2",
      latex: String.raw`\phi(n) = (p - 1)(q - 1)`,
      context: "Euler totient function for semiprime modulus n = p * q.",
      displayMode: "inline",
    },
    {
      slide: 9,
      title: "Normal Distribution Probability Density",
      id: "s9-omml-1",
      latex: String.raw`f(x) = \frac{1}{\sigma\sqrt{2\pi}} \exp\left(-\frac{(x - \mu)^2}{2\sigma^2}\right)`,
      context: "Gaussian probability density function.",
    },
  ];

  const slides: SlideDocument[] = [
    {
      slide_index: 1,
      has_semantic_title: true,
      title_text: "STEM Accessible Courseware Sample Deck",
      title_candidate: "STEM Accessible Courseware Sample Deck",
      blocks: [
        {
          element_id: "s1-p1",
          block_type: "paragraph",
          text: "Synthetic 10-slide STEM lecture deck demonstrating deterministic OpenXML math conversion, semantic headings, alt-text verification, and accessible HTML5 tables.",
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: "Introductory overview slide for MA1201 remediation walkthrough.",
      has_issues: false,
    },
    {
      slide_index: 2,
      has_semantic_title: true,
      title_text: "Definite Integral & Fundamental Theorem of Calculus",
      title_candidate: "Definite Integral & Fundamental Theorem of Calculus",
      blocks: [
        {
          element_id: "s2-p1",
          block_type: "paragraph",
          text: "Every continuous function on a closed interval [a, b] admits an antiderivative F(x) whose endpoint difference equals the signed area under the curve.",
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
        {
          element_id: "s2-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[0].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
        {
          element_id: "s2-omml-2",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[1].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 3,
      has_semantic_title: true,
      title_text: "Integration by Substitution & Change of Bounds",
      title_candidate: "Integration by Substitution & Change of Bounds",
      blocks: [
        {
          element_id: "s3-p1",
          block_type: "paragraph",
          text: "When substituting u = g(x) in a definite integral, transform both limits directly to avoid back-substituting at the end.",
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
        {
          element_id: "s3-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[2].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 4,
      has_semantic_title: true,
      title_text: "Polar Coordinates & Area Sector Formula",
      title_candidate: "Polar Coordinates & Area Sector Formula",
      blocks: [
        {
          element_id: "s4-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[3].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
        {
          element_id: "s4-img-1",
          block_type: "image",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text:
            "Polar graph of the cardioid r = 2(1 + cos theta) showing symmetry across the horizontal polar axis with maximum radius 4 at theta = 0.",
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 5,
      has_semantic_title: true,
      title_text: "Improper Integrals & Convergence Criterion",
      title_candidate: "Improper Integrals & Convergence Criterion",
      blocks: [
        {
          element_id: "s5-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[5].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
        {
          element_id: "s5-list-1",
          block_type: "list",
          text: null,
          items: [
            "Converges to 1 / (p - 1) whenever p > 1.",
            "Diverges to positive infinity for all p <= 1.",
          ],
          headers: null,
          rows: null,
          alt_text: null,
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 6,
      has_semantic_title: true,
      title_text: "Taylor Series Expansion Around x = a",
      title_candidate: "Taylor Series Expansion Around x = a",
      blocks: [
        {
          element_id: "s6-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[6].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 7,
      has_semantic_title: true,
      title_text: "RSA Modular Exponentiation & Euler Totient",
      title_candidate: "RSA Modular Exponentiation & Euler Totient",
      blocks: [
        {
          element_id: "s7-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[8].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 8,
      has_semantic_title: true,
      title_text: "Numerical Integration Error Comparison",
      title_candidate: "Numerical Integration Error Comparison",
      blocks: [
        {
          element_id: "s8-table-1",
          block_type: "table",
          text: null,
          items: null,
          headers: ["Rule", "Order of Accuracy", "Error Bound", "Best Use Case"],
          rows: [
            ["Midpoint", "O(h^2)", "|E| <= K(b-a)^3 / (24n^2)", "Smooth interior intervals"],
            ["Trapezoidal", "O(h^2)", "|E| <= K(b-a)^3 / (12n^2)", "Endpoint-sampled tabular data"],
            ["Simpson 1/3", "O(h^4)", "|E| <= M(b-a)^5 / (180n^4)", "High-precision smooth curves"],
          ],
          alt_text: null,
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: false,
    },
    {
      slide_index: 9,
      has_semantic_title: true,
      title_text: "Normal Distribution Probability Density",
      title_candidate: "Normal Distribution Probability Density",
      blocks: [
        {
          element_id: "s9-omml-1",
          block_type: "math_block",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text: null,
          latex: formulas[10].latex,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
        {
          element_id: "s9-img-1",
          block_type: "image",
          text: null,
          items: null,
          headers: null,
          rows: null,
          alt_text:
            "Bell-shaped normal distribution curve centered at mean mu with shaded 1-sigma (68.2%) and 2-sigma (95.4%) confidence regions.",
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
    {
      slide_index: 10,
      has_semantic_title: false,
      title_text: null,
      title_candidate: "Summary & Problem Set Checklist",
      blocks: [
        {
          element_id: "s10-list-1",
          block_type: "list",
          text: null,
          items: [
            "Verify all 11 OpenXML equations in Side-by-Side Review before publishing.",
            "Confirm figure alt text describes axis bounds and key inflection points.",
            "Test final HTML5 + MathML output with keyboard and screen reader navigation.",
          ],
          headers: null,
          rows: null,
          alt_text: null,
          latex: null,
          inline_math_ids: [],
          is_decorative: false,
          image_sha256: null,
        },
      ],
      speaker_notes: null,
      has_issues: true,
    },
  ];

  const issues: IssueDraft[] = [
    ...formulas.map<IssueDraft>((f) => ({
      element_id: f.id,
      page_number: f.slide,
      issue_type: "formula_omml",
      wcag_ref: "1.3.1",
      extraction_origin: "deterministic_omml",
      region_meta: {
        display_mode: f.displayMode ?? "block",
        is_inline: f.displayMode === "inline",
        complexity: f.displayMode === "inline" ? "simple_inline" : "expression",
      },
      image_sha256: null,
      suggested_decorative: false,
      quality_note: "Deterministic OpenXML <m:oMath> snapshot (offline sample mode).",
      context_text: f.context,
      crop_image_base64: null,
      draft_latex: f.latex,
      draft_alt_text: null,
      draft_heading: null,
      confidence_score: 0.99,
      needs_manual_edit: false,
    })),
    {
      element_id: "s4-img-1",
      page_number: 4,
      issue_type: "missing_alt",
      wcag_ref: "1.1.1",
      extraction_origin: "vision_llm_draft",
      region_meta: { display_mode: "block", is_inline: false },
      image_sha256: null,
      suggested_decorative: false,
      quality_note: "STEM figure missing PowerPoint alt text.",
      context_text: "Polar coordinate plot of cardioid r = 2(1 + cos theta).",
      crop_image_base64: null,
      draft_latex: null,
      draft_alt_text:
        "Polar graph of the cardioid r = 2(1 + cos theta) showing symmetry across the horizontal polar axis with maximum radius 4 at theta = 0.",
      draft_heading: null,
      confidence_score: 0.92,
      needs_manual_edit: false,
    },
    {
      element_id: "s9-img-1",
      page_number: 9,
      issue_type: "missing_alt",
      wcag_ref: "1.1.1",
      extraction_origin: "vision_llm_draft",
      region_meta: { display_mode: "block", is_inline: false },
      image_sha256: null,
      suggested_decorative: false,
      quality_note: "Gaussian distribution figure missing alt text.",
      context_text: "Normal distribution curve illustrating 68-95-99.7 empirical rule.",
      crop_image_base64: null,
      draft_latex: null,
      draft_alt_text:
        "Bell-shaped normal distribution curve centered at mean mu with shaded 1-sigma (68.2%) and 2-sigma (95.4%) confidence regions.",
      draft_heading: null,
      confidence_score: 0.93,
      needs_manual_edit: false,
    },
    {
      element_id: "s10-title",
      page_number: 10,
      issue_type: "missing_title",
      wcag_ref: "2.4.6",
      extraction_origin: "heuristic_candidate",
      region_meta: { display_mode: "block", is_inline: false },
      image_sha256: null,
      suggested_decorative: false,
      quality_note: "Slide 10 lacks a semantic title placeholder.",
      context_text: "Summary & Problem Set Checklist",
      crop_image_base64: null,
      draft_latex: null,
      draft_alt_text: null,
      draft_heading: "Summary & Problem Set Checklist",
      confidence_score: 0.95,
      needs_manual_edit: false,
    },
  ];

  return {
    document_id: documentId,
    file_type: "pptx",
    total_slides: 10,
    readiness_score_initial: 39,
    issues_detected: issues.length,
    stats: {
      total_slides: 10,
      slides_with_issues: 8,
      missing_titles: 1,
      total_images: 2,
      missing_alt: 2,
      decorative_images: 0,
      suggested_decorative_images: 0,
      unique_image_hashes: 2,
      omml_formulas: 11,
      bitmap_formulas: 0,
      image_only_slides: 0,
      charts_detected: 0,
      vision_api_calls: 0,
      vision_cache_hits: 0,
    },
    slides,
    issues,
  };
}
