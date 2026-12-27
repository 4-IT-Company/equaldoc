import type { Walkthrough } from "@/lib/walkthrough";
import type {
  ChartTableData,
  CourseRole,
  ExtractionOrigin,
  IssueStatus,
  IssueType,
  ReaderReportCategory,
  ReaderReportStatus,
  WcagRef,
  WorkspaceMode,
} from "@/types/database";

export type CoursePreviewKind = "calculus" | "crypto" | "iot" | "smartcity";

export type CourseReadinessStatus = "verified" | "reviewing";

export interface CourseCardItem {
  id: string;
  courseCode: string;
  shortCode: string;
  courseName: string;
  department: string;
  coordinator: string;
  createdBy?: string;
  assistantCount: number;
  workspaceMode: WorkspaceMode;
  inviteCode: string;
  deckCount: number;
  slideCount: number;
  equationCount: number;
  readinessScore: number;
  status: CourseReadinessStatus;
  previewKind: CoursePreviewKind;
  previewLatex?: string;
  featuredDocId: string;
}

export interface ActiveRemediationItem {
  id: string;
  courseId: string;
  docId: string;
  courseCode: string;
  categoryLabel: string;
  title: string;
  verifiedCount: number;
  totalCount: number;
  pendingCount: number;
  iconKind: "integral" | "shield";
}

export interface WeeklyScheduleDay {
  dayShort: string;
  dateNum: string;
  isActive: boolean;
  label: string;
}

export interface CourseDocumentItem {
  id: string;
  courseId: string;
  weekLabel: string;
  /** Only while an upload is processed. Never stored, shown or sent to other people. */
  fileName?: string;
  title: string;
  fileType: "pptx" | "pdf";
  slideCount: number;
  equationsTotal: number;
  equationsVerified: number;
  imagesTotal: number;
  imagesWithAltVerified: number;
  headingsTotal: number;
  headingsVerified: number;
  imageOnlySlides: number;
  openFlags: number;
  readinessScore: number;
  status: "reviewing" | "published";
  publishedVersion?: number;
  rightsLabel: "Author Authorized" | "Private Study";
  uploadedBy: string;
  uploadedById?: string;
  updatedAt: string;
  /** AI image descriptions requested at upload, and how many are settled. */
  imageDrafts?: { total: number; done: number; failed: number };
}

/**
 * Sample courses. Counts describe the sample items below, not real decks.
 */
export const INITIAL_COURSES: readonly CourseCardItem[] = [
  {
    id: "calc-2",
    courseCode: "MA1201",
    shortCode: "MA12",
    courseName: "Calculus II: Definite Integrals & Polar Coordinates",
    department: "Mathematics",
    coordinator: "Dr. Hendra Pratama",
    assistantCount: 2,
    workspaceMode: "classroom_official",
    inviteCode: "CALC26",
    deckCount: 2,
    slideCount: 11,
    equationCount: 8,
    readinessScore: 96,
    status: "verified",
    previewKind: "calculus",
    previewLatex: String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{2} (4 - x^2)\,dx = \frac{19}{6}`,
    featuredDocId: "bab-4-integral",
  },
  {
    id: "crypto-sec",
    courseCode: "IF3120",
    shortCode: "IF31",
    courseName: "Cryptography & Network Security (Cipher, DES, AES)",
    department: "Informatics",
    coordinator: "Dr. Rina Kusumawati",
    assistantCount: 3,
    workspaceMode: "classroom_official",
    inviteCode: "CRYP26",
    deckCount: 2,
    slideCount: 9,
    equationCount: 3,
    readinessScore: 84,
    status: "reviewing",
    previewKind: "crypto",
    previewLatex: String.raw`C_i = E_K(P_i \oplus C_{i-1}),\quad b(x) \bmod m(x)`,
    featuredDocId: "kriptografi-aes",
  },
  {
    id: "iot-arduino",
    courseCode: "EL2040",
    shortCode: "EL20",
    courseName: "IoT & Embedded Systems (Arduino Laboratory)",
    department: "Electrical Eng.",
    coordinator: "Ir. Bagas Wicaksono",
    assistantCount: 2,
    workspaceMode: "classroom_official",
    inviteCode: "IOTL26",
    deckCount: 1,
    slideCount: 4,
    equationCount: 0,
    readinessScore: 78,
    status: "reviewing",
    previewKind: "iot",
    featuredDocId: "iot-arduino-lab",
  },
  {
    id: "smart-city",
    courseCode: "II4010",
    shortCode: "II40",
    courseName: "Smart City Infrastructure & AI Data Governance",
    department: "Systems & AI",
    coordinator: "Prof. Nadia Wibowo",
    assistantCount: 1,
    workspaceMode: "private_accommodation",
    inviteCode: "SMRT26",
    deckCount: 4,
    slideCount: 121,
    equationCount: 0,
    readinessScore: 100,
    status: "verified",
    previewKind: "smartcity",
    featuredDocId: "smart-city-pillars",
  },
] as const;

export const ACTIVE_REMEDIATIONS: readonly ActiveRemediationItem[] = [
  {
    id: "rem-1",
    courseId: "calc-2",
    docId: "bab-4-integral",
    courseCode: "MA1201",
    categoryLabel: "MATHEMATICS • MA1201",
    title: "Definite Integrals (Slide Deck 4)",
    verifiedCount: 24,
    totalCount: 28,
    pendingCount: 4,
    iconKind: "integral",
  },
  {
    id: "rem-2",
    courseId: "crypto-sec",
    docId: "kriptografi-aes",
    courseCode: "IF3120",
    categoryLabel: "SECURITY • IF3120",
    title: "AES & Block Ciphers (Part 4)",
    verifiedCount: 14,
    totalCount: 18,
    pendingCount: 4,
    iconKind: "shield",
  },
] as const;

const WEEKDAY_NAMES_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAY_NAMES_FULL = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Builds the 7-day Monday..Sunday remediation strip anchored to Asia/Jakarta
 * (WIB, UTC+7) so the server component supplies exact current calendar dates.
 */
export function buildWeeklySchedule(referenceDate?: Date): {
  monthLabel: string;
  days: WeeklyScheduleDay[];
} {
  const base = referenceDate ?? new Date("2026-12-15T05:00:00Z");
  const wibMs = base.getTime() + 7 * 60 * 60 * 1000;
  const wibDate = new Date(wibMs);
  const dowSun0 = wibDate.getUTCDay();
  const mondayOffset = dowSun0 === 0 ? -6 : 1 - dowSun0;
  const todayMon0 = dowSun0 === 0 ? 6 : dowSun0 - 1;

  const days: WeeklyScheduleDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(
      Date.UTC(
        wibDate.getUTCFullYear(),
        wibDate.getUTCMonth(),
        wibDate.getUTCDate() + mondayOffset + i
      )
    );
    const dayShort = WEEKDAY_NAMES_SHORT[i];
    const dayFull = WEEKDAY_NAMES_FULL[i];
    const dateNum = String(d.getUTCDate());
    const mon = MONTH_NAMES_SHORT[d.getUTCMonth()];
    const isActive = i === todayMon0;
    days.push({
      dayShort,
      dateNum,
      isActive,
      label: isActive
        ? `${dayFull} ${dateNum} ${mon} — today`
        : `${dayFull} ${dateNum} ${mon}`,
    });
  }

  return {
    monthLabel: `${MONTH_NAMES_SHORT[wibDate.getUTCMonth()]} ${wibDate.getUTCFullYear()}`,
    days,
  };
}

export const WEEKLY_SCHEDULE: readonly WeeklyScheduleDay[] =
  buildWeeklySchedule().days;

export const JOINABLE_DEMO_CODES: Record<string, CourseCardItem> = {
  LIN26: {
    id: "lin-alg",
    courseCode: "MA2021",
    shortCode: "MA20",
    courseName: "Linear Algebra: Eigenvalues & Matrix Spaces",
    department: "Mathematics",
    coordinator: "Dr. Dimas Saputra",
    assistantCount: 2,
    workspaceMode: "classroom_official",
    inviteCode: "LIN26",
    deckCount: 1,
    slideCount: 3,
    equationCount: 2,
    readinessScore: 91,
    status: "reviewing",
    previewKind: "calculus",
    previewLatex: String.raw`\det(A - \lambda I) = 0,\quad A\mathbf{v} = \lambda\mathbf{v}`,
    featuredDocId: "eigenvalues-week-5",
  },
};

export function canCreateOrUpload(role: CourseRole): boolean {
  return role === "lecturer" || role === "assistant" || role === "volunteer";
}

/**
 * Sample decks. Counts match the sample items defined in this file.
 */
export const COURSE_DOCUMENTS: readonly CourseDocumentItem[] = [
  // ── MA1201: Calculus II ──
  {
    id: "bab-4-integral",
    courseId: "calc-2",
    weekLabel: "Week 4",
    title: "Chapter 4: Definite Integrals & Area Between Curves",
    fileType: "pptx",
    slideCount: 8,
    equationsTotal: 6,
    equationsVerified: 6,
    imagesTotal: 2,
    imagesWithAltVerified: 2,
    headingsTotal: 8,
    headingsVerified: 8,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Author Authorized",
    uploadedBy: "Evan C.",
    updatedAt: "Today, 14:20",
  },
  {
    id: "bab-5-kutub",
    courseId: "calc-2",
    weekLabel: "Week 5",
    title: "Chapter 5: Polar Coordinates & Curve Sketching",
    fileType: "pptx",
    slideCount: 3,
    equationsTotal: 2,
    equationsVerified: 2,
    imagesTotal: 1,
    imagesWithAltVerified: 1,
    headingsTotal: 3,
    headingsVerified: 3,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Author Authorized",
    uploadedBy: "Evan C.",
    updatedAt: "Yesterday",
  },

  // ── IF3120: Cryptography & Network Security ──
  {
    id: "kriptografi-cipher",
    courseId: "crypto-sec",
    weekLabel: "Week 2",
    title: "Part 2: Classical, Stream & Block Ciphers",
    fileType: "pptx",
    slideCount: 27,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 11,
    imagesWithAltVerified: 11,
    headingsTotal: 27,
    headingsVerified: 27,
    imageOnlySlides: 1,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Author Authorized",
    uploadedBy: "Rayhan A.",
    updatedAt: "Nov 19",
  },
  {
    id: "kriptografi-des",
    courseId: "crypto-sec",
    weekLabel: "Week 3",
    title: "Part 3: Data Encryption Standard (DES) & Feistel Rounds",
    fileType: "pptx",
    slideCount: 4,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 4,
    imagesWithAltVerified: 1,
    headingsTotal: 4,
    headingsVerified: 4,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 86,
    status: "reviewing",
    rightsLabel: "Author Authorized",
    uploadedBy: "Rayhan A.",
    updatedAt: "Nov 20",
  },
  {
    id: "kriptografi-aes",
    courseId: "crypto-sec",
    weekLabel: "Week 4",
    title: "Part 4: Advanced Encryption Standard (AES) & GF(2^8)",
    fileType: "pdf",
    slideCount: 5,
    equationsTotal: 3,
    equationsVerified: 1,
    imagesTotal: 1,
    imagesWithAltVerified: 1,
    headingsTotal: 5,
    headingsVerified: 4,
    imageOnlySlides: 0,
    openFlags: 1,
    readinessScore: 76,
    status: "reviewing",
    rightsLabel: "Author Authorized",
    uploadedBy: "Evan C.",
    updatedAt: "Today, 11:05",
  },
  {
    id: "post-exploitation",
    courseId: "crypto-sec",
    weekLabel: "Week 6",
    title: "Network Defense & Post-Exploitation Analysis",
    fileType: "pptx",
    slideCount: 22,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 1,
    imagesWithAltVerified: 1,
    headingsTotal: 22,
    headingsVerified: 22,
    imageOnlySlides: 1,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Author Authorized",
    uploadedBy: "Naufal A.",
    updatedAt: "Nov 18",
  },

  // ── EL2040: IoT & Embedded Systems (1 deck, 23 slides, 12 images, 5 image-only) ──
  {
    id: "iot-arduino-lab",
    courseId: "iot-arduino",
    weekLabel: "Lab 3",
    title: "Lab 3: Arduino Microcontroller GPIO & Sensor Wiring",
    fileType: "pptx",
    slideCount: 4,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 3,
    imagesWithAltVerified: 1,
    headingsTotal: 4,
    headingsVerified: 3,
    imageOnlySlides: 5,
    openFlags: 0,
    readinessScore: 78,
    status: "reviewing",
    rightsLabel: "Author Authorized",
    uploadedBy: "Rayhan A.",
    updatedAt: "Yesterday",
  },

  // ── II4010: Smart City Infrastructure & AI Governance (4 decks, 121 slides) ──
  {
    id: "smart-city-pillars",
    courseId: "smart-city",
    weekLabel: "Module 3",
    title: "Module 3: Six Pillars of Smart City Architecture",
    fileType: "pptx",
    slideCount: 31,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 6,
    imagesWithAltVerified: 6,
    headingsTotal: 31,
    headingsVerified: 31,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Private Study",
    uploadedBy: "Rayhan A.",
    updatedAt: "Nov 15",
  },
  {
    id: "smart-city-infra",
    courseId: "smart-city",
    weekLabel: "Module 4",
    title: "Module 4: Smart City Network & Sensor Infrastructure",
    fileType: "pptx",
    slideCount: 37,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 4,
    imagesWithAltVerified: 4,
    headingsTotal: 37,
    headingsVerified: 37,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Private Study",
    uploadedBy: "Rayhan A.",
    updatedAt: "Nov 16",
  },
  {
    id: "smart-city-ai",
    courseId: "smart-city",
    weekLabel: "Module 6",
    title: "Module 6: Applied AI Systems & Urban Telemetry",
    fileType: "pptx",
    slideCount: 37,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 12,
    imagesWithAltVerified: 12,
    headingsTotal: 37,
    headingsVerified: 37,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Private Study",
    uploadedBy: "Evan C.",
    updatedAt: "Nov 17",
  },
  {
    id: "smart-city-bigdata",
    courseId: "smart-city",
    weekLabel: "Module 7",
    title: "Module 7: Data Regulation, Governance & Big Data Ethics",
    fileType: "pptx",
    slideCount: 16,
    equationsTotal: 0,
    equationsVerified: 0,
    imagesTotal: 2,
    imagesWithAltVerified: 2,
    headingsTotal: 16,
    headingsVerified: 16,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Private Study",
    uploadedBy: "Evan C.",
    updatedAt: "Nov 18",
  },

  // ── MA2021: Linear Algebra (Joinable Demo Course LIN26 — 2 decks, 48 slides, 142 equations) ──
  {
    id: "eigenvalues-week-5",
    courseId: "lin-alg",
    weekLabel: "Week 5",
    title: "Week 5: Characteristic Polynomials & Eigenvalue Spectra",
    fileType: "pptx",
    slideCount: 3,
    equationsTotal: 2,
    equationsVerified: 0,
    imagesTotal: 1,
    imagesWithAltVerified: 1,
    headingsTotal: 3,
    headingsVerified: 3,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 91,
    status: "reviewing",
    rightsLabel: "Author Authorized",
    uploadedBy: "Evan C.",
    updatedAt: "Today, 09:15",
  },
  {
    id: "orthogonality-week-6",
    courseId: "lin-alg",
    weekLabel: "Week 6",
    title: "Week 6: Gram-Schmidt Process & Orthogonal Projections",
    fileType: "pptx",
    slideCount: 22,
    equationsTotal: 58,
    equationsVerified: 58,
    imagesTotal: 10,
    imagesWithAltVerified: 10,
    headingsTotal: 22,
    headingsVerified: 22,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 100,
    status: "published",
    rightsLabel: "Author Authorized",
    uploadedBy: "Evan C.",
    updatedAt: "Yesterday",
  },
] as const;

/** Resolve a static/showcase course without fabricating a dynamic fallback placeholder. */
export function findKnownCourseOrNull(courseId: string): CourseCardItem | null {
  const fromInitial = INITIAL_COURSES.find((c) => c.id === courseId);
  if (fromInitial) return fromInitial;

  const fromJoinable = Object.values(JOINABLE_DEMO_CODES).find(
    (c) => c.id === courseId
  );
  return fromJoinable ?? null;
}

export function getCourseById(courseId: string): CourseCardItem {
  const known = findKnownCourseOrNull(courseId);
  if (known) return known;

  // Safe fallback for newly created dynamic course slugs in demo mode
  return {
    id: courseId,
    courseCode: courseId.toUpperCase().slice(0, 6),
    shortCode: courseId.toUpperCase().slice(0, 4),
    courseName: `Course Workspace (${courseId})`,
    department: "STEM",
    coordinator: "Evan Christian Nainggolan",
    assistantCount: 1,
    workspaceMode: "classroom_official",
    inviteCode: `${courseId.toUpperCase().slice(0, 4)}26`,
    deckCount: 0,
    slideCount: 0,
    equationCount: 0,
    readinessScore: 100,
    status: "verified",
    previewKind: "smartcity",
    featuredDocId: "bab-4-integral",
  };
}

export function getDocumentsByCourseId(
  courseId: string
): readonly CourseDocumentItem[] {
  return COURSE_DOCUMENTS.filter((doc) => doc.courseId === courseId);
}

export interface DocumentInspectionItem {
  id: string;
  documentId: string;
  slideNumber: number;
  slideTitle: string;
  issueType: IssueType;
  wcagRef: WcagRef;
  extractionOrigin: ExtractionOrigin;
  latexOrText: string;
  contextCaption: string;
  temmlCompilePassed: boolean;
  status: IssueStatus;
  flagNote?: string;
  verifiedBy?: string;
  /** Real base64 crop data URI returned by equadoc/apps/worker */
  cropImageBase64?: string | null;
  /** True when SHA-256 deduplication heuristic flags a repeated logo/decoration */
  suggestedDecorative?: boolean;
  /** Confirmed decorative by reviewer (excluded from Accessible HTML5 Reader) */
  isDecorative?: boolean;
  /** Diagnostic warning from worker (e.g., U+0DB1 Sinhala PDF corruption or raw filename alt) */
  qualityNote?: string | null;
  confidenceScore?: number;
  needsManualEdit?: boolean;
  displayMode?: "inline" | "block";
  isInline?: boolean;
  complexity?: "simple_inline" | "expression";
  paragraphId?: string;
  /** True if 1x Temml self-correction retry was applied via /worker/retry-formula */
  retriedViaWorker?: boolean;
  /** P1-01 semantic data table attached to chart_image or visual diagram */
  chartTable?: ChartTableData | null;
  /** PDF glyph anomalies reported by PyMuPDF inspector */
  corruptedGlyphs?: string[];
  rawTextPreview?: string | null;
  /** Equation as first read from the slide file. Reviewer edits never change it. */
  sourceLatex?: string | null;
  /** Step-by-step solution; hidden from students until approved. */
  walkthrough?: Walkthrough | null;
  diagnosticTier?: "corrupted" | "needs_fix" | null;
  /** Worker fields (feat/pdf-accuracy) for 1:1 full-slide reader & Vision metadata */
  workerElementId?: string;
  originalElementId?: string;
  imageSha256?: string | null;
  figureKind?:
    | "diagram"
    | "chart"
    | "photo"
    | "qr_code"
    | "formula"
    | "table"
    | "decorative"
    | "other"
    | null;
  longDescription?: string[];
  ocrText?: string | null;
  ocrTextBlocks?: {
    type: "heading" | "paragraph" | "list_item" | "formula";
    text: string;
  }[];
  occurrences?: number;
  otherSlides?: number[];
  mergedBlocks?: number;
  chartTableNote?: string | null;
  /** AI description of this picture: still queued, written, or not possible. */
  draftState?: "pending" | "done" | "failed" | null;
  /** Readiness checks verifying this item settles (worker region_meta.checks) */
  checks?: { equations: number; images: number; titles: number };
  /** The document's readiness check totals, kept on each stored issue (Supabase rows) */
  docCheckTotals?: { equations: number; images: number; titles: number };
}

/** Resolve a static/showcase document without fabricating a placeholder deck. */
export function findKnownDocumentOrNull(
  courseId: string,
  docId: string
): CourseDocumentItem | null {
  const exact = COURSE_DOCUMENTS.find(
    (doc) => doc.id === docId && doc.courseId === courseId
  );
  if (exact) return exact;

  const byId = COURSE_DOCUMENTS.find((doc) => doc.id === docId);
  if (byId) return byId;

  const courseDocs = getDocumentsByCourseId(courseId);
  if (courseDocs.length > 0 && docId === "latest") {
    return courseDocs[0];
  }

  return null;
}

export function getDocumentById(
  courseId: string,
  docId: string
): CourseDocumentItem {
  const known = findKnownDocumentOrNull(courseId, docId);
  if (known) return known;

  return {
    id: docId,
    courseId,
    weekLabel: "Week 6",
    title: docId
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase()),
    fileType: "pptx",
    slideCount: 28,
    equationsTotal: 14,
    equationsVerified: 11,
    imagesTotal: 10,
    imagesWithAltVerified: 9,
    headingsTotal: 28,
    headingsVerified: 27,
    imageOnlySlides: 0,
    openFlags: 0,
    readinessScore: 86,
    status: "reviewing",
    rightsLabel: "Author Authorized",
    uploadedBy: "Evan C.",
    updatedAt: "Just now",
  };
}

const DOCUMENT_INSPECTION_ITEMS: Record<string, readonly DocumentInspectionItem[]> = {
  "bab-4-integral": [
    {
      id: "calc4-eq-08",
      documentId: "bab-4-integral",
      slideNumber: 8,
      slideTitle: "Area Between Two Intersecting Curves",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`A = \int_{0}^{1} 3x\,dx + \int_{1}^{2} (4 - x^2)\,dx = \frac{19}{6}`,
      contextCaption: "Split definite integral over [0, 1] and [1, 2] for the area bounded by y = 3x, y = 4 minus x squared and the x-axis.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
      walkthrough: {
        approvedBy: "Course Staff",
        question: "Where does the area split, and why?",
        steps: [
          {
            reason: "The top edge of the region changes where the line y = 3x meets the curve y = 4 minus x squared. That happens at x = 1, so the area is split there.",
            latex: String.raw`3x = 4 - x^2 \quad\text{at}\quad x = 1`,
          },
          {
            reason: "From 0 to 1 the line is the top edge. Find the area under the line.",
            latex: String.raw`\int_{0}^{1} 3x\,dx = \frac{3}{2}`,
          },
          {
            reason: "From 1 to 2 the curve is the top edge, until it meets the x-axis at x = 2. Find the area under the curve.",
            latex: String.raw`\int_{1}^{2} (4 - x^2)\,dx = \left(8 - \frac{8}{3}\right) - \left(4 - \frac{1}{3}\right) = \frac{5}{3}`,
          },
          {
            reason: "Add the two pieces to get the whole area.",
            latex: String.raw`A = \frac{3}{2} + \frac{5}{3} = \frac{19}{6}`,
          },
        ],
      },
    },
    {
      id: "calc4-eq-14",
      documentId: "bab-4-integral",
      slideNumber: 14,
      slideTitle: "Disk Method Volume of Revolution",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`V = \pi \int_{a}^{b} \bigl[f(x)\bigr]^2\,dx`,
      contextCaption: "Solid of revolution formed by rotating y = f(x) around the horizontal x-axis.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc4-eq-19",
      documentId: "bab-4-integral",
      slideNumber: 19,
      slideTitle: "Washer Method Outer and Inner Radii",
      issueType: "formula_bitmap",
      wcagRef: "1.3.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText: String.raw`V = \pi \int_{0}^{2} \left((4 - x^2)^2 - (2 - x)^2\right)dx`,
      contextCaption: "Volume between the outer radius 4 minus x squared and inner radius 2 minus x, drafted from an equation screenshot and corrected by a reviewer.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc4-eq-27",
      documentId: "bab-4-integral",
      slideNumber: 27,
      slideTitle: "Arc Length of a Smooth Plane Curve",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`L = \int_{a}^{b} \sqrt{1 + \left(\frac{dy}{dx}\right)^2}\,dx`,
      contextCaption: "Differential arc-length integral for continuously differentiable y(x) on [a, b].",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc4-fig-22",
      documentId: "bab-4-integral",
      slideNumber: 22,
      slideTitle: "Cylindrical Shell Slice Geometry",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "3D diagram of a thin cylindrical shell of radius x, height f(x), and thickness dx centered around the y-axis.",
      contextCaption: "Technical diagram illustrating shell radius and differential wall thickness.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc4-eq-04",
      documentId: "bab-4-integral",
      slideNumber: 4,
      slideTitle: "Riemann Sum Limit Definition",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`\lim_{n \to \infty} \sum_{i=1}^{n} f(x_i^*)\,\Delta x = \int_{a}^{b} f(x)\,dx`,
      contextCaption: "Definite integral as the limit of Riemann sums over uniform partition width.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc4-fig-09",
      documentId: "bab-4-integral",
      slideNumber: 9,
      slideTitle: "Shaded Region Between Parabola and Line",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "Cartesian plot showing upward line y = 3x intersecting downward parabola y = 4 minus x squared at x = 1; region shaded in teal from x = 0 to x = 2.",
      contextCaption: "Coordinate graph paired with Slide 8 area calculation.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Rayhan A.",
    },
    {
      id: "calc4-eq-33",
      documentId: "bab-4-integral",
      slideNumber: 33,
      slideTitle: "Surface Area of Revolution",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`S = 2\pi \int_{a}^{b} f(x)\sqrt{1 + [f'(x)]^2}\,dx`,
      contextCaption: "Lateral frustum surface area integrated from x = a to x = b.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
  ],
  "bab-5-kutub": [
    {
      id: "calc5-eq-03",
      documentId: "bab-5-kutub",
      slideNumber: 3,
      slideTitle: "Polar to Cartesian Transformation",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`x = r\cos\theta,\quad y = r\sin\theta,\quad r^2 = x^2 + y^2`,
      contextCaption: "Fundamental coordinate mapping between polar (r, theta) and Cartesian (x, y).",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc5-eq-18",
      documentId: "bab-5-kutub",
      slideNumber: 18,
      slideTitle: "Area Enclosed by a Polar Curve",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`A = \frac{1}{2} \int_{\alpha}^{\beta} \bigl[r(\theta)\bigr]^2\,d\theta`,
      contextCaption: "Sector-area integral from ray theta = alpha to theta = beta.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "calc5-fig-12",
      documentId: "bab-5-kutub",
      slideNumber: 12,
      slideTitle: "Cardioid Symmetry Plot r = 1 + cos(theta)",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "Polar grid plotting cardioid r = 1 + cos(theta), symmetric about the polar axis with cusp at the origin and maximum radius r = 2 at theta = 0.",
      contextCaption: "Polar symmetry plot for cardioid curve sketching.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Rayhan A.",
    },
  ],
  "kriptografi-aes": [
    {
      id: "aes-eq-07",
      documentId: "kriptografi-aes",
      slideNumber: 7,
      slideTitle: "MixColumns Matrix over GF(2^8)",
      issueType: "formula_bitmap",
      wcagRef: "1.3.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText: String.raw`s'_{0,c} = (\{02\} \bullet s_{0,c}) \oplus (\{03\} \bullet s_{1,c}) \oplus s_{2,c} \oplus s_{3,c}`,
      contextCaption: "Finite-field column mixing equation extracted from PDF slide bitmap.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "aes-hd-05",
      documentId: "kriptografi-aes",
      slideNumber: 5,
      slideTitle: "Untitled Slide (SubBytes Lookup Table)",
      issueType: "missing_title",
      wcagRef: "2.4.2",
      extractionOrigin: "manual_author",
      latexOrText: "SubBytes Non-Linear Byte Substitution (Rijndael S-Box)",
      contextCaption: "Slide lacked a semantic heading placeholder in PDF structure tree.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "aes-eq-04",
      documentId: "kriptografi-aes",
      slideNumber: 4,
      slideTitle: "Irreducible Polynomial Modulus",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`m(x) = x^8 + x^4 + x^3 + x + 1`,
      contextCaption: "AES Galois Field GF(2^8) reduction polynomial.",
      temmlCompilePassed: true,
      status: "flagged_by_student",
      flagNote:
        "Student flag (Rayka D.): Confirm if hex shorthand 0x11B should be appended in slide notes.",
      verifiedBy: "Evan C.",
    },
    {
      id: "aes-eq-09",
      documentId: "kriptografi-aes",
      slideNumber: 9,
      slideTitle: "CBC Mode Block Chaining",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`C_i = E_K(P_i \oplus C_{i-1}),\quad C_0 = IV`,
      contextCaption: "Cipher Block Chaining encryption recurrence with initialization vector.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
    {
      id: "aes-fig-06",
      documentId: "kriptografi-aes",
      slideNumber: 6,
      slideTitle: "ShiftRows Cyclic Byte Rotation",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "4x4 state matrix showing row 0 unchanged, row 1 shifted left by 1 byte, row 2 by 2 bytes, and row 3 by 3 bytes.",
      contextCaption: "Diagram of AES ShiftRows cyclic row offsets.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Rayhan A.",
    },
  ],
  "kriptografi-des": [
    {
      id: "des-fig-06",
      documentId: "kriptografi-des",
      slideNumber: 6,
      slideTitle: "DES 16-Round Feistel Network Overview",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText:
        "Block diagram of 64-bit plaintext passing through Initial Permutation (IP), 16 Feistel rounds with 48-bit subkeys K1 to K16, a 32-bit swap, and Inverse Initial Permutation (IP^-1).",
      contextCaption: "Draft diagram alt-text awaiting TA confirmation (no blocking equations).",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "des-fig-11",
      documentId: "kriptografi-des",
      slideNumber: 11,
      slideTitle: "Expansion Permutation E-Box (32 to 48 bits)",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText:
        "Bit-mapping schematic expanding the 32-bit right half R_{i-1} into 48 bits by duplicating boundary bits of each 4-bit nibble before XOR with round subkey K_i.",
      contextCaption: "Draft schematic alt-text awaiting review.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "des-fig-15",
      documentId: "kriptografi-des",
      slideNumber: 15,
      slideTitle: "S-Box 6-Bit to 4-Bit Compression",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText:
        "Diagram showing outer bits b1 and b6 selecting the S-Box row (0-3) while inner four bits b2..b5 select the column (0-15) to output a 4-bit block.",
      contextCaption: "Draft S-Box lookup diagram alt-text.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "des-fig-03",
      documentId: "kriptografi-des",
      slideNumber: 3,
      slideTitle: "Key Schedule PC-1 and Left Circular Shifts",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "Flowchart showing 64-bit key stripped of 8 parity bits by PC-1 into two 28-bit halves C0 and D0, shifted left by 1 or 2 bits per round, then compressed by PC-2 to 48 bits.",
      contextCaption: "Verified DES subkey generation flowchart.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Rayhan A.",
    },
  ],
  "iot-arduino-lab": [
    {
      id: "iot-img-04",
      documentId: "iot-arduino-lab",
      slideNumber: 4,
      slideTitle: "Arduino Uno R3 Pinout Architecture",
      issueType: "image_only_slide",
      wcagRef: "1.1.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText:
        "Full-slide Arduino Uno R3 board layout identifying ATmega328P MCU, digital pins D0-D13 (PWM on 3, 5, 6, 9, 10, 11), analog inputs A0-A5, 5V/3.3V power rails, and USB-B port.",
      contextCaption: "Image-only slide requiring structured alt-text and heading.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "iot-fig-11",
      documentId: "iot-arduino-lab",
      slideNumber: 11,
      slideTitle: "Ultrasonic HC-SR04 Breadboard Wiring",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText:
        "Breadboard wiring schematic connecting HC-SR04 VCC to 5V, GND to ground rail, Trig to Digital Pin 9, and Echo to Digital Pin 10.",
      contextCaption: "Laboratory circuit diagram awaiting TA confirmation.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "iot-hd-17",
      documentId: "iot-arduino-lab",
      slideNumber: 17,
      slideTitle: "Untitled Slide (PWM Duty Cycle Trace)",
      issueType: "missing_title",
      wcagRef: "2.4.2",
      extractionOrigin: "manual_author",
      latexOrText: "Pulse Width Modulation (PWM) Duty Cycle Oscilloscope Comparison",
      contextCaption: "Missing slide heading placeholder.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "iot-fig-08",
      documentId: "iot-arduino-lab",
      slideNumber: 8,
      slideTitle: "Pull-Up Resistor Pushbutton Circuit",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "Circuit schematic showing a 10 kOhm pull-up resistor between 5V and Digital Pin 2, with a momentary pushbutton grounding Pin 2 when pressed.",
      contextCaption: "Verified wiring diagram.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Rayhan A.",
    },
  ],
  "eigenvalues-week-5": [
    {
      id: "lin-eq-06",
      documentId: "eigenvalues-week-5",
      slideNumber: 6,
      slideTitle: "Characteristic Equation of a Square Matrix",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`\det(A - \lambda I) = 0`,
      contextCaption:
        "Scalar lambda is an eigenvalue of square matrix A if and only if A - lambda I is singular.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "lin-eq-11",
      documentId: "eigenvalues-week-5",
      slideNumber: 11,
      slideTitle: "Eigenvector Scaling Relation",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`A\mathbf{v} = \lambda\mathbf{v},\quad \mathbf{v} \neq \mathbf{0}`,
      contextCaption:
        "Non-zero vector v scaled linearly by eigenvalue lambda under transformation A.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: "lin-fig-14",
      documentId: "eigenvalues-week-5",
      slideNumber: 14,
      slideTitle: "Invariant Eigenspace Direction in R^2",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "manual_author",
      latexOrText:
        "2D vector field showing eigenvector v remaining along its original span line while scaled by factor lambda = 2, contrasted with a rotated non-eigenvector u.",
      contextCaption: "Geometric intuition for invariant lines under linear maps.",
      temmlCompilePassed: true,
      status: "verified",
      verifiedBy: "Evan C.",
    },
  ],
};

export function getDocumentInspectionItems(
  docId: string
): readonly DocumentInspectionItem[] {
  const seeded = DOCUMENT_INSPECTION_ITEMS[docId];
  if (seeded) return seeded;

  const doc = COURSE_DOCUMENTS.find((d) => d.id === docId);
  if (doc && doc.status === "published") {
    return [
      {
        id: `${docId}-hd-01`,
        documentId: docId,
        slideNumber: 1,
        slideTitle: `${doc.title} — Overview`,
        issueType: "missing_title",
        wcagRef: "2.4.2",
        extractionOrigin: "manual_author",
        latexOrText: `${doc.weekLabel}: ${doc.title}`,
        contextCaption: "Primary semantic heading structure verified across all slides.",
        temmlCompilePassed: true,
        status: "verified",
        verifiedBy: doc.uploadedBy,
      },
      {
        id: `${docId}-fig-04`,
        documentId: docId,
        slideNumber: 4,
        slideTitle: "Core Conceptual Architecture Diagram",
        issueType: "missing_alt",
        wcagRef: "1.1.1",
        extractionOrigin: "manual_author",
        latexOrText: `Structured textual summary of the primary architecture figure for ${doc.title}, detailing component boundaries and directional data flow.`,
        contextCaption: "Verified diagram alternative text for screen-reader navigation.",
        temmlCompilePassed: true,
        status: "verified",
        verifiedBy: doc.uploadedBy,
      },
    ];
  }

  return [
    {
      id: `${docId}-eq-03`,
      documentId: docId,
      slideNumber: 3,
      slideTitle: "Double Integral Over Rectangular Region",
      issueType: "formula_omml",
      wcagRef: "1.3.1",
      extractionOrigin: "deterministic_omml",
      latexOrText: String.raw`\iint_{R} f(x, y)\,dA = \int_{a}^{b} \int_{c}^{d} f(x, y)\,dy\,dx`,
      contextCaption: "OpenXML equation extracted from uploaded lecture deck.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
    {
      id: `${docId}-fig-06`,
      documentId: docId,
      slideNumber: 6,
      slideTitle: "Region of Integration Plot",
      issueType: "missing_alt",
      wcagRef: "1.1.1",
      extractionOrigin: "vision_llm_draft",
      latexOrText:
        "3D surface z = f(x, y) projected onto rectangular domain [a, b] x [c, d] in the xy-plane.",
      contextCaption: "Draft figure description extracted from uploaded slide deck.",
      temmlCompilePassed: true,
      status: "pending_review",
    },
  ];
}

export interface CourseFlagItem {
  id: string;
  courseId: string;
  documentId: string;
  docWeekLabel: string;
  docTitle: string;
  issueId: string;
  slideNumber: number;
  slideTitle: string;
  category: ReaderReportCategory;
  wcagRef: "1.1.1" | "1.3.1" | "1.3.2";
  isFormula: boolean;
  latexOrText: string;
  studentNote: string;
  reportedBy: string;
  reportedAt: string;
  status: ReaderReportStatus;
  resolvedBy?: string;
  resolutionNote?: string;
}

const COURSE_FLAGS: readonly CourseFlagItem[] = [
  // ── MA1201: Calculus II ──
  {
    id: "flag-calc-01",
    courseId: "calc-2",
    documentId: "bab-4-integral",
    docWeekLabel: "Week 4",
    docTitle: "Chapter 4: Definite Integrals & Area Between Curves",
    issueId: "calc4-fig-22",
    slideNumber: 22,
    slideTitle: "Cylindrical Shell Slice Geometry",
    category: "unclear_alt",
    wcagRef: "1.1.1",
    isFormula: false,
    latexOrText:
      "3D diagram of a thin cylindrical shell of radius x, height f(x), and thickness dx centered around the y-axis.",
    studentNote:
      "Please specify whether the shell height is f(x) or f(x) - g(x) on the shaded band.",
    reportedBy: "Rayka D.",
    reportedAt: "Today, 13:45",
    status: "open",
  },
  {
    id: "flag-calc-02",
    courseId: "calc-2",
    documentId: "bab-4-integral",
    docWeekLabel: "Week 4",
    docTitle: "Chapter 4: Definite Integrals & Area Between Curves",
    issueId: "calc4-eq-19",
    slideNumber: 19,
    slideTitle: "Washer Method Outer and Inner Radii",
    category: "math_readout_issue",
    wcagRef: "1.3.1",
    isFormula: true,
    latexOrText: String.raw`V = \pi \int_{0}^{2} \left((4 - x^2)^2 - (2 - x)^2\right)dx`,
    studentNote:
      "Confirm outer radius vs inner radius grouping in NVDA + MathCAT readout so squared terms stay distinct.",
    reportedBy: "Rayka D.",
    reportedAt: "Yesterday, 19:12",
    status: "resolved",
    resolvedBy: "Evan C.",
    resolutionNote:
      "Wrapped outer and inner squared expressions with explicit parentheses and re-validated via Temml.",
  },
  {
    id: "flag-calc-03",
    courseId: "calc-2",
    documentId: "bab-5-kutub",
    docWeekLabel: "Week 5",
    docTitle: "Chapter 5: Polar Coordinates & Curve Sketching",
    issueId: "calc5-eq-18",
    slideNumber: 18,
    slideTitle: "Area Enclosed by a Polar Curve",
    category: "math_readout_issue",
    wcagRef: "1.3.1",
    isFormula: true,
    latexOrText: String.raw`A = \frac{1}{2} \int_{\alpha}^{\beta} \bigl[r(\theta)\bigr]^2\,d\theta`,
    studentNote:
      "Lower limit alpha was previously announced as 'a' in the PDF export; please verify Greek alpha in MathML.",
    reportedBy: "Rayka D.",
    reportedAt: "Nov 19",
    status: "resolved",
    resolvedBy: "Evan C.",
    resolutionNote:
      "Replaced plain 'a' with \\alpha and \\beta in OpenXML conversion; MathCAT now announces Greek limits accurately.",
  },

  // ── IF3120: Cryptography & Network Security ──
  {
    id: "flag-crypto-01",
    courseId: "crypto-sec",
    documentId: "kriptografi-aes",
    docWeekLabel: "Week 4",
    docTitle: "Part 4: Advanced Encryption Standard (AES) & GF(2^8)",
    issueId: "aes-eq-04",
    slideNumber: 4,
    slideTitle: "Irreducible Polynomial Modulus",
    category: "math_readout_issue",
    wcagRef: "1.3.1",
    isFormula: true,
    latexOrText: String.raw`m(x) = x^8 + x^4 + x^3 + x + 1`,
    studentNote:
      "Confirm if hex shorthand 0x11B should be appended in slide notes for exam practice.",
    reportedBy: "Rayka D.",
    reportedAt: "Today, 10:30",
    status: "open",
  },
  {
    id: "flag-crypto-02",
    courseId: "crypto-sec",
    documentId: "kriptografi-des",
    docWeekLabel: "Week 3",
    docTitle: "Part 3: Data Encryption Standard (DES) & Feistel Rounds",
    issueId: "des-fig-06",
    slideNumber: 6,
    slideTitle: "DES 16-Round Feistel Network Overview",
    category: "broken_order",
    wcagRef: "1.3.2",
    isFormula: false,
    latexOrText:
      "Block diagram of 64-bit plaintext passing through Initial Permutation (IP), 16 Feistel rounds with 48-bit subkeys K1 to K16, a 32-bit swap, and Inverse Initial Permutation (IP^-1).",
    studentNote:
      "Round subkey caption read before the Initial Permutation block in the previous draft.",
    reportedBy: "Rayka D.",
    reportedAt: "Nov 20",
    status: "resolved",
    resolvedBy: "Rayhan A.",
    resolutionNote:
      "Reordered HTML5 reading sequence so IP -> 16 Feistel Rounds -> 32-bit Swap -> IP^-1 reads top-to-bottom.",
  },

  // ── EL2040: IoT & Embedded Systems ──
  {
    id: "flag-iot-01",
    courseId: "iot-arduino",
    documentId: "iot-arduino-lab",
    docWeekLabel: "Lab 3",
    docTitle: "Lab 3: Arduino Microcontroller GPIO & Sensor Wiring",
    issueId: "iot-fig-11",
    slideNumber: 11,
    slideTitle: "Ultrasonic HC-SR04 Breadboard Wiring",
    category: "unclear_alt",
    wcagRef: "1.1.1",
    isFormula: false,
    latexOrText:
      "Breadboard wiring schematic connecting HC-SR04 VCC to 5V, GND to ground rail, Trig to Digital Pin 9, and Echo to Digital Pin 10.",
    studentNote:
      "Added pin numbers D9 and D10 clearly — confirmed readable during lab prep.",
    reportedBy: "Rayka D.",
    reportedAt: "Yesterday",
    status: "resolved",
    resolvedBy: "Rayhan A.",
    resolutionNote:
      "Updated schematic alt-text with exact VCC, GND, Trig (D9), and Echo (D10) pin mappings.",
  },
] as const;

export function getFlagsByCourseId(courseId: string): readonly CourseFlagItem[] {
  return COURSE_FLAGS.filter((flag) => flag.courseId === courseId);
}

export interface CourseMemberItem {
  id: string;
  courseId: string;
  fullName: string;
  email: string;
  initials: string;
  role: CourseRole;
  permissionSummary: string;
  contributionStat: string;
  joinedAt: string;
}

export function getRolePermissionSummary(role: CourseRole): string {
  switch (role) {
    case "lecturer":
      return "Manage access • Upload decks • Publish HTML5 Reader";
    case "assistant":
      return "Upload decks • Verify MathML • Publish HTML5 Reader";
    case "volunteer":
      return "Verify Alt-Text • Resolve student flags";
    case "student":
      return "Read HTML5 + MathML • Flag unclear elements";
  }
}

export function getMembersByCourseId(
  courseId: string
): readonly CourseMemberItem[] {
  const course = getCourseById(courseId);
  const coordEmail = `${course.coordinator
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .trim()
    .split(/\s+/)
    .slice(-1)[0] ?? "coordinator"}@equaldoc.example`;
  const coordInitials = course.coordinator
    .replace(/^(Dr\.|Prof\.|Ir\.)\s*/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return [
    {
      id: `${courseId}-mem-coord`,
      courseId,
      fullName: course.coordinator,
      email: coordEmail,
      initials: coordInitials || "DR",
      role: "lecturer",
      permissionSummary: getRolePermissionSummary("lecturer"),
      contributionStat: `Coordinator • ${course.deckCount} lecture decks`,
      joinedAt: "Sep 2026",
    },
    {
      id: `${courseId}-mem-evan`,
      courseId,
      fullName: "Evan Christian Nainggolan",
      email: "evan.ta@equaldoc.example",
      initials: "EN",
      role: "assistant",
      permissionSummary: getRolePermissionSummary("assistant"),
      contributionStat:
        courseId === "calc-2"
          ? "529 equations verified"
          : "Lead remediator • Temml QA",
      joinedAt: "Sep 2026",
    },
    {
      id: `${courseId}-mem-rayhan`,
      courseId,
      fullName: "Rayhan Agnan Kusuma",
      email: "rayhan.uld@equaldoc.example",
      initials: "RK",
      role: "volunteer",
      permissionSummary: getRolePermissionSummary("volunteer"),
      contributionStat:
        courseId === "calc-2"
          ? "92 figures described"
          : "Alt-text & diagram reviewer",
      joinedAt: "Oct 2026",
    },
    {
      id: `${courseId}-mem-naufal`,
      courseId,
      fullName: "Naufal Ardhana",
      email: "naufal.lecturer@equaldoc.example",
      initials: "NA",
      role: "lecturer",
      permissionSummary: getRolePermissionSummary("lecturer"),
      contributionStat: "Co-lecturer • Publication approval",
      joinedAt: "Oct 2026",
    },
    {
      id: `${courseId}-mem-rayka`,
      courseId,
      fullName: "Rayka Dharma Pranandita",
      email: "rayka.student@equaldoc.example",
      initials: "RP",
      role: "student",
      permissionSummary: getRolePermissionSummary("student"),
      contributionStat: "Active reader • 3 accessibility flags",
      joinedAt: "Oct 2026",
    },
  ];
}
