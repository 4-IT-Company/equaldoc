import type { CourseRole } from "@/types/database";

export type WorkspacePageId =
  | "courses"
  | "course-detail"
  | "document-overview"
  | "document-review"
  | "accessible-reader"
  | "course-flags"
  | "course-members";

export type TourPlacement = "bottom" | "top" | "right" | "left";

export interface TourStep {
  id: string;
  selector: string;
  title: string;
  description: string;
  preferredPlacement?: TourPlacement;
  roles?: readonly CourseRole[];
}

export interface RoleGuideStep {
  title: string;
  detail: string;
}

export interface RoleGuidebookContent {
  role: CourseRole;
  roleLabel: string;
  roleBadge: string;
  tagline: string;
  summary: string;
  capabilities: readonly string[];
  steps: readonly RoleGuideStep[];
}

export interface PageGuideMeta {
  id: WorkspacePageId;
  title: string;
  subtitle: string;
  tips: readonly string[];
  shortcuts: readonly { keys: string; label: string }[];
}

/**
 * Tailored quick-start handbooks for all 4 Equadoc roles (synced with demo-auth.ts).
 */
export const ROLE_GUIDEBOOKS: Record<CourseRole, RoleGuidebookContent> = {
  assistant: {
    role: "assistant",
    roleLabel: "Teaching Assistant",
    roleBadge: "TA",
    tagline: "MathML verification & deck publishing",
    summary:
      "Upload STEM lecture decks, verify extracted formulas side-by-side with Temml, and publish screen-reader-ready HTML5 editions.",
    capabilities: [
      "Upload .pptx / .pdf",
      "Verify MathML",
      "Publish HTML5",
      "Manage Flags",
    ],
    steps: [
      {
        title: "Upload & Inspect Slides",
        detail:
          "Add .pptx or .pdf decks inside any course so Equadoc extracts equations, diagrams, and slide headings deterministically.",
      },
      {
        title: "Verify Side-by-Side",
        detail:
          "Compare each slide crop against live Temml MathML and the NVDA + MathCAT speech preview. Equations are verified one by one.",
      },
      {
        title: "Unlock & Publish",
        detail:
          "Once zero blocking equations remain, publish the deck so students receive navigable HTML5 + MathML immediately.",
      },
    ],
  },
  volunteer: {
    role: "volunteer",
    roleLabel: "Peer Volunteer",
    roleBadge: "ULD",
    tagline: "Alt-text drafting & flag resolution",
    summary:
      "Support campus disability units by writing clear technical alt-text for STEM diagrams and resolving student-flagged blocks.",
    capabilities: [
      "Private ULD Decks",
      "Draft Alt-Text",
      "Mark Decorative",
      "Resolve Flags",
    ],
    steps: [
      {
        title: "Open Assigned Study Decks",
        detail:
          "Filter courses by Private mode to work inside restricted ULD accommodation decks or collaborative classroom courses.",
      },
      {
        title: "Describe Figures Clearly",
        detail:
          "Write concise alt-text covering axes, curves, and key labels, or mark purely visual ornaments as Decorative.",
      },
      {
        title: "Clear Student Flags",
        detail:
          "Use Student Flags to jump directly to slides where learners reported unclear readouts or reading order issues.",
      },
    ],
  },
  student: {
    role: "student",
    roleLabel: "Student Reader",
    roleBadge: "Reader",
    tagline: "Accessible HTML5 + MathML study",
    summary:
      "Read verified STEM lecture slides in clean HTML5 with navigable MathML equations and flag any unclear elements for TAs.",
    capabilities: [
      "Join via Code",
      "HTML5 + MathML Reader",
      "130% & High Contrast",
      "Flag Blocks",
    ],
    steps: [
      {
        title: "Join & Open Your Course",
        detail:
          "Click Join Sample Course (1 .pptx) or enter invite code CALC26 / LIN26 to open published decks straight into the Accessible Reader.",
      },
      {
        title: "Tune Display Controls",
        detail:
          "Scale prose and MathML equations up to 130%, toggle High Contrast, and jump cleanly using the Slide Outline.",
      },
      {
        title: "Flag Unclear Elements",
        detail:
          "If an equation readout or diagram description feels ambiguous in NVDA + MathCAT, click Flag Element to notify staff.",
      },
    ],
  },
  lecturer: {
    role: "lecturer",
    roleLabel: "Course Lecturer",
    roleBadge: "Lecturer",
    tagline: "Course governance & publish approval",
    summary:
      "Manage official classroom workspaces, staff permissions, invite codes, and pre-publish WCAG 2.2 AA accessibility gates.",
    capabilities: [
      "Create Courses",
      "Rotate Invite Codes",
      "Role Access (RBAC)",
      "Approve & Publish",
    ],
    steps: [
      {
        title: "Set Up Official Classrooms",
        detail:
          "Create Classroom Official courses, share or rotate invite codes, and manage TA, ULD Volunteer, and Student access.",
      },
      {
        title: "Monitor Readiness & Gates",
        detail:
          "Track course-wide WCAG 2.2 AA readiness bars and inspect ADR-004 formula verification gates on every deck.",
      },
      {
        title: "Publish Verified Courseware",
        detail:
          "Confirm every blocking equation compiles cleanly in Temml before publishing the HTML5 edition to enrolled students.",
      },
    ],
  },
};

export const PAGE_GUIDE_META: Record<WorkspacePageId, PageGuideMeta> = {
  courses: {
    id: "courses",
    title: "Courses Workspace",
    subtitle: "Overview, live remediation queue, and course directory.",
    tips: [
      "Use Official and Private filters to separate lecturer-authorized courses from restricted ULD accommodation decks.",
      "Switch demo roles anytime from the topbar link or right-hand profile card to preview role permissions.",
    ],
    shortcuts: [
      { keys: "⌘K / Ctrl+K", label: "Focus course search" },
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
      { keys: "Esc", label: "Close active modal or tour" },
    ],
  },
  "course-detail": {
    id: "course-detail",
    title: "Course Decks",
    subtitle: "Inspect lecture decks, readiness scores, and sub-sections.",
    tips: [
      "Click a deck title to open its Accessibility Overview (or Reader directly when signed in as a Student).",
      "Share the header invite code so students and volunteers can join the exact classroom workspace.",
    ],
    shortcuts: [
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
      { keys: "Esc", label: "Close active modal or tour" },
    ],
  },
  "document-overview": {
    id: "document-overview",
    title: "Document Overview",
    subtitle: "Pre-publish ADR-004 gates and per-slide issue queue.",
    tips: [
      "Publish stays locked until every detected equation is verified individually and passes Temml MathML compilation.",
      "Filter the slide inventory by Action Needed, Equations, or Visuals to prioritize remaining remediation.",
    ],
    shortcuts: [
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
      { keys: "Esc", label: "Close active modal or tour" },
    ],
  },
  "document-review": {
    id: "document-review",
    title: "Side-by-Side Review",
    subtitle: "Verify original slide crops against live MathML or alt-text.",
    tips: [
      "Inspect the rendered MathML and NVDA + MathCAT spoken preview before pressing Verify & Next.",
      "Use Mark Decorative for visual ornaments so screen readers skip them instead of reading redundant text.",
    ],
    shortcuts: [
      { keys: "Alt+Shift+A", label: "Verify active item & advance" },
      { keys: "Alt+Shift+E", label: "Focus LaTeX / alt-text editor" },
      { keys: "Alt+Shift+N / P", label: "Next / Previous queue item" },
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
    ],
  },
  "accessible-reader": {
    id: "accessible-reader",
    title: "Accessible Reader",
    subtitle: "WCAG 2.2 AA HTML5 + navigable MathML reading view.",
    tips: [
      "Scale text and MathML simultaneously up to 130% or enable High Contrast without horizontal clipping.",
      "Every verified equation exposes semantic <math> markup for arrow-key exploration in NVDA + MathCAT.",
    ],
    shortcuts: [
      { keys: "H", label: "Jump slide headings (NVDA)" },
      { keys: "Enter", label: "Explore MathML terms (MathCAT)" },
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
    ],
  },
  "course-flags": {
    id: "course-flags",
    title: "Student Flags",
    subtitle: "Triage learner-reported MathML and diagram issues.",
    tips: [
      "Click Open in Side-by-Side Review on any flag to edit the exact slide block, then mark the flag Resolved.",
      "Use status pills to separate active Open reports from already verified fixes.",
    ],
    shortcuts: [
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
      { keys: "Esc", label: "Close active modal or tour" },
    ],
  },
  "course-members": {
    id: "course-members",
    title: "Members & Access",
    subtitle: "Classroom mode toggle, invite rotation, and role management.",
    tips: [
      "Switch between Classroom Official and Private Study (ULD) to reflect content rights and RLS isolation.",
      "Rotate the invite code whenever you need to revoke an older enrollment link.",
    ],
    shortcuts: [
      { keys: "Alt+Shift+G", label: "Open / close Role Guidebook" },
      { keys: "Esc", label: "Close active modal or tour" },
    ],
  },
};

export function getTourStepsForPage(
  pageId: WorkspacePageId,
  role: CourseRole
): TourStep[] {
  const isStudent = role === "student";

  const allStepsByPage: Record<WorkspacePageId, TourStep[]> = {
    courses: [
      {
        id: "courses-sidebar",
        selector: '[data-tour="sidebar-nav"]',
        title: "Workspace Navigation",
        description:
          "Jump between Courses, Side-by-Side Review, Accessible Reader, Student Flags, and Members. Collapse the rail anytime beside Menu.",
        preferredPlacement: "right",
      },
      {
        id: "courses-search",
        selector: '[data-tour="course-search"]',
        title: "Instant Course Search",
        description:
          "Filter STEM courses by code, title, coordinator, or department—or press Command+K / Ctrl+K from anywhere on this page.",
        preferredPlacement: "bottom",
      },
      {
        id: "courses-actions",
        selector: '[data-tour="course-actions"]',
        title: isStudent ? "Join a Course with Code" : "Create or Join Courses",
        description: isStudent
          ? "Enter a classroom invite code (try demo code CALC26 or LIN26) to access verified HTML5 + MathML lecture decks."
          : "Enroll in a course using Join Code (CALC26 or LIN26), or spin up a new blank Classroom Official or Private ULD course workspace.",
        preferredPlacement: "bottom",
      },
      {
        id: "courses-continue",
        selector: '[data-tour="continue-remediation"]',
        title: "Continue Remediation",
        description:
          "Pick up active lecture reviews right where you left off, with live verification progress for formulas and slide headings.",
        preferredPlacement: "bottom",
      },
      {
        id: "courses-grid",
        selector: '[data-tour="course-grid"]',
        title: isStudent
          ? "Start with 1 Sample .pptx or Your Courses"
          : "Start Empty or Add 1 Sample .pptx",
        description: isStudent
          ? "Click Join Sample Course (1 .pptx) to load 1 accessible deck right away, or browse enrolled STEM courses here."
          : "Begin with a blank course or click Add Sample Deck (1 .pptx) to inspect 1 real STEM PowerPoint deck with live MathML previews and WCAG 2.2 AA readiness badges.",
        preferredPlacement: "top",
      },
      {
        id: "courses-role-panel",
        selector: '[data-tour="role-switcher"]',
        title: "Active Role & Quick Switcher",
        description:
          "See live deck, equation, and flag counts for your current role, or switch between TA, ULD, Reader, and Lecturer views.",
        preferredPlacement: "left",
      },
      {
        id: "courses-guidebook",
        selector: '[data-tour="guidebook-trigger"]',
        title: "Role Guidebook & Replay Anytime",
        description:
          "Open your role-tailored manual, page tips, and keyboard shortcuts—or click Replay Tour whenever you want this walkthrough again.",
        preferredPlacement: "bottom",
      },
    ],
    "course-detail": [
      {
        id: "detail-metrics",
        selector: '[data-tour="course-header-metrics"]',
        title: "Course Readiness Snapshot",
        description:
          "Track overall WCAG 2.2 AA readiness, total detected equations, and unresolved student flags across this course.",
        preferredPlacement: "bottom",
      },
      {
        id: "detail-subtabs",
        selector: '[data-tour="course-subtabs"]',
        title: "Course Sections",
        description:
          "Switch seamlessly between Lecture Decks, Student Flags, and Members & Access governance.",
        preferredPlacement: "bottom",
      },
      {
        id: "detail-upload",
        selector: '[data-tour="course-upload-cta"]',
        title: "Upload Slide Deck",
        description:
          "Submit a .pptx or .pdf slide deck for deterministic equation extraction, visual cropping, and WCAG audit.",
        preferredPlacement: "bottom",
        roles: ["assistant", "volunteer", "lecturer"],
      },
      {
        id: "detail-table",
        selector: '[data-tour="course-decks-table"]',
        title: "Lecture Decks Audit Table",
        description:
          "Inspect MathML, figure alt-text, and heading progress per deck, then launch Overview, Review, or Reader.",
        preferredPlacement: "top",
      },
    ],
    "document-overview": [
      {
        id: "overview-gates",
        selector: '[data-tour="doc-publish-gates"]',
        title: "ADR-004 Pre-Publish Gates",
        description:
          "Every detected formula must be individually verified and compiled with Temml before the HTML5 Reader can be published.",
        preferredPlacement: "bottom",
      },
      {
        id: "overview-audit",
        selector: '[data-tour="doc-audit-cards"]',
        title: "Accessibility Breakdown",
        description:
          "Compare MathML equation accuracy, figure alt-text coverage, and slide heading structure at a glance.",
        preferredPlacement: "bottom",
      },
      {
        id: "overview-cta",
        selector: '[data-tour="doc-review-cta"]',
        title: isStudent ? "Open Accessible Reader" : "Start Review or Publish",
        description: isStudent
          ? "Launch the screen-reader-ready HTML5 + MathML view for this lecture deck."
          : "Jump directly to the first pending item in Side-by-Side Review, or publish once all blocking equations pass.",
        preferredPlacement: "bottom",
      },
    ],
    "document-review": [
      {
        id: "review-hotkeys",
        selector: '[data-tour="review-hotkeys-toggle"]',
        title: "Screen-Reader-Safe Hotkeys",
        description:
          "Toggle Alt+Shift+A/E/N/P modifier shortcuts on or off anytime so single-key screen-reader navigation stays safe (WCAG 2.1.4).",
        preferredPlacement: "bottom",
        roles: ["assistant", "volunteer", "lecturer"],
      },
      {
        id: "review-queue",
        selector: '[data-tour="review-queue-strip"]',
        title: "Verification Queue & Progress",
        description:
          "Filter between All, Pending, and Verified items and step sequentially across extracted equations and figures.",
        preferredPlacement: "bottom",
      },
      {
        id: "review-source",
        selector: '[data-tour="review-source-pane"]',
        title: "Original Slide Region",
        description:
          "Inspect the exact cropped image, schematic, or source formula extracted from the original .pptx or .pdf slide.",
        preferredPlacement: "right",
      },
      {
        id: "review-editor",
        selector: '[data-tour="review-editor-pane"]',
        title: "Live Temml & Speech Preview",
        description:
          "Edit LaTeX or alt-text with instant MathML rendering and spoken NVDA + MathCAT preview, then verify individually.",
        preferredPlacement: "left",
      },
    ],
    "accessible-reader": [
      {
        id: "reader-controls",
        selector: '[data-tour="reader-display-controls"]',
        title: "Zoom & High Contrast",
        description:
          "Scale body text and MathML formulas cleanly up to 130% or toggle High Contrast mode for comfortable low-vision reading.",
        preferredPlacement: "bottom",
      },
      {
        id: "reader-outline",
        selector: '[data-tour="reader-outline"]',
        title: "Semantic Slide Outline",
        description:
          "Jump directly to any slide heading, equation, or technical diagram while preserving logical reading order.",
        preferredPlacement: "right",
      },
      {
        id: "reader-sheet",
        selector: '[data-tour="reader-content"]',
        title: "HTML5 + MathML Reading Sheet",
        description:
          "Read verified equations with semantic MathML markup or click Flag Element on any item that needs clearer explanation.",
        preferredPlacement: "left",
      },
    ],
    "course-flags": [
      {
        id: "flags-summary",
        selector: '[data-tour="flags-summary"]',
        title: "Open vs Resolved Queue",
        description:
          "Monitor how many student accessibility reports still need attention in this course.",
        preferredPlacement: "bottom",
      },
      {
        id: "flags-filters",
        selector: '[data-tour="flags-filters"]',
        title: "Filter Student Reports",
        description:
          "Narrow flags by Open or Resolved status, or search by slide number, note, or category.",
        preferredPlacement: "bottom",
      },
      {
        id: "flags-list",
        selector: '[data-tour="flags-list"]',
        title: "Jump to Fix & Resolve",
        description:
          "Open any flagged item straight inside Side-by-Side Review, update the MathML or alt-text, and mark it Resolved.",
        preferredPlacement: "top",
      },
    ],
    "course-members": [
      {
        id: "members-access",
        selector: '[data-tour="members-access-controls"]',
        title: "Workspace Mode & Invite Code",
        description:
          "Switch between Classroom Official and Private Study (ULD) isolation, or copy and rotate the active invite code.",
        preferredPlacement: "bottom",
      },
      {
        id: "members-invite",
        selector: '[data-tour="members-invite-cta"]',
        title: "Invite Collaborators",
        description:
          "Add Lecturers, Teaching Assistants, ULD Peer Volunteers, or Student Readers by institutional email.",
        preferredPlacement: "bottom",
        roles: ["lecturer", "assistant"],
      },
      {
        id: "members-table",
        selector: '[data-tour="members-table"]',
        title: "Role Directory (RBAC)",
        description:
          "Review enrolled members, functional permissions, and adjust classroom roles without storing any medical fields.",
        preferredPlacement: "top",
      },
    ],
  };

  return (allStepsByPage[pageId] ?? []).filter(
    (step) => !step.roles || step.roles.includes(role)
  );
}
