"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import {
  getDocumentInspectionItems,
  getFlagsByCourseId,
  getMembersByCourseId,
  getRolePermissionSummary,
  type ActiveRemediationItem,
  type CourseCardItem,
  type CourseDocumentItem,
  type CourseFlagItem,
  type CourseMemberItem,
  type DocumentInspectionItem,
} from "@/lib/mock-data";
import { computeReadiness } from "@/lib/readiness";
import type { SlideDocument } from "@/types/worker";
import {
  isFormulaIssue,
  type CourseRole,
  type ReaderReportCategory,
  type WorkspaceMode,
} from "@/types/database";

export const DEMO_WORKSPACE_STORAGE_KEY = "equadoc_demo_workspace_v2";
const WORKSPACE_STORE_EVENT = "equadoc-workspace-store-change";

export interface DemoWorkspaceState {
  customCourses: CourseCardItem[];
  courseOverrides: Record<string, Partial<CourseCardItem>>;
  customDocuments: CourseDocumentItem[];
  documentOverrides: Record<string, Partial<CourseDocumentItem>>;
  slidesByDocId: Record<string, SlideDocument[]>;
  itemsByDocId: Record<string, DocumentInspectionItem[]>;
  flagsByCourseId: Record<string, CourseFlagItem[]>;
  membersByCourseId: Record<string, CourseMemberItem[]>;
}

const EMPTY_STATE: DemoWorkspaceState = {
  customCourses: [],
  courseOverrides: {},
  customDocuments: [],
  documentOverrides: {},
  slidesByDocId: {},
  itemsByDocId: {},
  flagsByCourseId: {},
  membersByCourseId: {},
};

/**
 * In-memory module store ensures zero-latency cross-route sync even when
 * FastAPI returns large base64 PNG crops that exceed localStorage 5MB quota.
 * All mutations are also persisted permanently on the Next.js server via POST /api/workspace.
 */
let memoryState: DemoWorkspaceState = EMPTY_STATE;
let memoryInitialized = false;
let stateVersion = 0;

function normalizeState(
  parsed: Partial<DemoWorkspaceState> | null | undefined
): DemoWorkspaceState {
  if (!parsed) return EMPTY_STATE;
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
}

function ensureMemoryHydrated(): DemoWorkspaceState {
  if (typeof window === "undefined") return EMPTY_STATE;
  if (!memoryInitialized) {
    memoryInitialized = true;
    try {
      const raw = window.localStorage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
      if (raw) {
        memoryState = normalizeState(
          JSON.parse(raw) as Partial<DemoWorkspaceState>
        );
      }
    } catch {
      memoryState = EMPTY_STATE;
    }
  }
  return memoryState;
}

function subscribeWorkspaceStore(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(WORKSPACE_STORE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(WORKSPACE_STORE_EVENT, handler);
  };
}

function getWorkspaceStoreVersion(): number {
  if (typeof window === "undefined") return 0;
  ensureMemoryHydrated();
  return stateVersion;
}

function writeState(next: DemoWorkspaceState): void {
  if (typeof window === "undefined") return;
  memoryInitialized = true;
  memoryState = next;
  stateVersion += 1;

  try {
    window.localStorage.setItem(
      DEMO_WORKSPACE_STORAGE_KEY,
      JSON.stringify(next)
    );
  } catch {
    // If large crop_image_base64 payloads exceed 5MB localStorage quota, store lightweight mirror
    try {
      const strippedItems: Record<string, DocumentInspectionItem[]> = {};
      for (const [docId, items] of Object.entries(next.itemsByDocId)) {
        strippedItems[docId] = items.map((item) => ({
          ...item,
          cropImageBase64: null,
        }));
      }
      window.localStorage.setItem(
        DEMO_WORKSPACE_STORAGE_KEY,
        JSON.stringify({ ...next, itemsByDocId: strippedItems })
      );
    } catch {
      // Server database (.data/equadoc-db.json) remains authoritative
    }
  }

  window.dispatchEvent(new Event(WORKSPACE_STORE_EVENT));
}

function updateState(
  updater: (prev: DemoWorkspaceState) => DemoWorkspaceState
): void {
  const prev = ensureMemoryHydrated();
  const next = updater(prev);
  writeState(next);
}

export interface WorkspaceMutationResult {
  ok: boolean;
  joinedCourseId?: string;
  error?: string;
  state?: Partial<DemoWorkspaceState>;
}

const pendingMutationPromises = new Set<Promise<unknown>>();

function trackPendingMutation<T>(promise: Promise<T>): Promise<T> {
  pendingMutationPromises.add(promise);
  return promise.finally(() => {
    pendingMutationPromises.delete(promise);
  });
}

/**
 * Waits until all in-flight workspace mutations (e.g. final formula
 * verification before clicking Publish) finish committing to the server.
 */
export async function flushPendingWorkspaceMutations(): Promise<void> {
  while (pendingMutationPromises.size > 0) {
    await Promise.allSettled(Array.from(pendingMutationPromises));
  }
}

function captureStateSnapshot(): DemoWorkspaceState {
  const cur = ensureMemoryHydrated();
  return {
    customCourses: [...cur.customCourses],
    courseOverrides: { ...cur.courseOverrides },
    customDocuments: [...cur.customDocuments],
    documentOverrides: { ...cur.documentOverrides },
    slidesByDocId: { ...cur.slidesByDocId },
    itemsByDocId: { ...cur.itemsByDocId },
    flagsByCourseId: { ...cur.flagsByCourseId },
    membersByCourseId: { ...cur.membersByCourseId },
  };
}

function persistMutationToServer(
  payload: Record<string, unknown>,
  options?: { syncBack?: boolean; rollbackState?: DemoWorkspaceState }
): Promise<WorkspaceMutationResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: true });
  }
  const req = fetch("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then(async (res): Promise<WorkspaceMutationResult> => {
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        joinedCourseId?: string;
        error?: string;
        state?: Partial<DemoWorkspaceState>;
      };
      if (res.ok && options?.syncBack && data.state) {
        writeState(normalizeState(data.state));
      } else if (!res.ok) {
        if (data.state) {
          writeState(normalizeState(data.state));
        } else if (options?.rollbackState) {
          writeState(options.rollbackState);
        }
      }
      return {
        ok: res.ok,
        joinedCourseId: data.joinedCourseId,
        error: data.error,
        state: data.state,
      };
    })
    .catch((): WorkspaceMutationResult => {
      if (options?.rollbackState) {
        writeState(options.rollbackState);
      }
      return { ok: false, error: "Network error reaching workspace API." };
    });

  return trackPendingMutation(req);
}

export function clearClientWorkspaceCache(): void {
  if (typeof window === "undefined") return;
  memoryState = EMPTY_STATE;
  memoryInitialized = true;
  stateVersion += 1;
  try {
    window.localStorage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    window.dispatchEvent(new Event(WORKSPACE_STORE_EVENT));
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Hydrates client memory + localStorage cleanly from an authoritative SSR
 * snapshot without triggering redundant fetches or stale flashes.
 */
export function hydrateWorkspaceFromServerState(
  serverState: Partial<DemoWorkspaceState> | null | undefined
): void {
  if (typeof window === "undefined" || !serverState) return;
  const normalized = normalizeState(serverState);
  writeState(normalized);
}

export interface CourseServerSnapshot {
  enabled?: boolean;
  course: CourseCardItem;
  documents?: readonly CourseDocumentItem[];
  document?: CourseDocumentItem;
  flags?: readonly CourseFlagItem[];
  members?: readonly CourseMemberItem[];
  docId?: string;
  items?: readonly DocumentInspectionItem[];
  slides?: readonly SlideDocument[];
}

function buildInitialStateFromCourseSnapshot(
  snapshot: CourseServerSnapshot
): Partial<DemoWorkspaceState> {
  const courseId = snapshot.course.id;
  const targetDocId = snapshot.docId ?? snapshot.document?.id;
  return {
    customCourses: [snapshot.course],
    customDocuments: snapshot.documents
      ? [...snapshot.documents]
      : snapshot.document
        ? [snapshot.document]
        : [],
    flagsByCourseId: snapshot.flags
      ? { [courseId]: [...snapshot.flags] }
      : {},
    membersByCourseId: snapshot.members
      ? { [courseId]: [...snapshot.members] }
      : {},
    itemsByDocId:
      targetDocId && snapshot.items
        ? { [targetDocId]: [...snapshot.items] }
        : {},
    slidesByDocId:
      targetDocId && snapshot.slides
        ? { [targetDocId]: [...snapshot.slides] }
        : {},
  };
}

/**
 * Reconciles a single course/document's authoritative SSR snapshot into the
 * client store so server-side changes by other course members (flags, joins,
 * role updates, newly published editions) are never masked by stale localStorage.
 */
export function hydrateCourseSnapshotFromServer(
  snapshot: CourseServerSnapshot
): void {
  if (typeof window === "undefined") return;
  if (snapshot.enabled === false || snapshot.course.id === "calc-2") return;
  if (pendingMutationPromises.size > 0) return;

  updateState((prev) => {
    const courseId = snapshot.course.id;
    const nextCourseOverrides = { ...prev.courseOverrides };
    delete nextCourseOverrides[courseId];

    const hasCourse = prev.customCourses.some((c) => c.id === courseId);
    const nextCourses = hasCourse
      ? prev.customCourses.map((c) =>
          c.id === courseId ? snapshot.course : c
        )
      : [snapshot.course, ...prev.customCourses];

    const nextDocOverrides = { ...prev.documentOverrides };
    let nextDocs = prev.customDocuments;
    if (snapshot.documents) {
      const incomingIds = new Set(snapshot.documents.map((d) => d.id));
      for (const id of incomingIds) {
        delete nextDocOverrides[id];
      }
      nextDocs = [
        ...snapshot.documents,
        ...prev.customDocuments.filter(
          (d) => d.courseId !== courseId && !incomingIds.has(d.id)
        ),
      ];
    } else if (snapshot.document) {
      const doc = snapshot.document;
      delete nextDocOverrides[doc.id];
      const hasDoc = prev.customDocuments.some((d) => d.id === doc.id);
      nextDocs = hasDoc
        ? prev.customDocuments.map((d) => (d.id === doc.id ? doc : d))
        : [doc, ...prev.customDocuments];
    }

    const nextFlagsByCourseId = snapshot.flags
      ? { ...prev.flagsByCourseId, [courseId]: [...snapshot.flags] }
      : prev.flagsByCourseId;

    const nextMembersByCourseId = snapshot.members
      ? { ...prev.membersByCourseId, [courseId]: [...snapshot.members] }
      : prev.membersByCourseId;

    const targetDocId = snapshot.docId ?? snapshot.document?.id;
    let nextItemsByDocId = prev.itemsByDocId;
    if (targetDocId && snapshot.items) {
      const prevCropById = new Map<string, string>();
      for (const prevItem of prev.itemsByDocId[targetDocId] ?? []) {
        if (prevItem.cropImageBase64) {
          prevCropById.set(prevItem.id, prevItem.cropImageBase64);
        }
      }
      nextItemsByDocId = {
        ...prev.itemsByDocId,
        [targetDocId]: snapshot.items.map((item) => {
          if (!item.cropImageBase64) {
            const cachedCrop = prevCropById.get(item.id);
            if (cachedCrop) {
              return { ...item, cropImageBase64: cachedCrop };
            }
          }
          return item;
        }),
      };
    }

    const nextSlidesByDocId =
      targetDocId && snapshot.slides
        ? { ...prev.slidesByDocId, [targetDocId]: [...snapshot.slides] }
        : prev.slidesByDocId;

    return {
      ...prev,
      customCourses: nextCourses,
      courseOverrides: nextCourseOverrides,
      customDocuments: nextDocs,
      documentOverrides: nextDocOverrides,
      flagsByCourseId: nextFlagsByCourseId,
      membersByCourseId: nextMembersByCourseId,
      itemsByDocId: nextItemsByDocId,
      slidesByDocId: nextSlidesByDocId,
    };
  });
}

/**
 * Fetches authoritative server database state into the client store so
 * refreshes, role switches, and multi-tab sessions stay 100% synced.
 */
export async function syncWorkspaceFromServer(): Promise<DemoWorkspaceState | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/workspace", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      state?: Partial<DemoWorkspaceState>;
    };
    if (data.state) {
      const normalized = normalizeState(data.state);
      writeState(normalized);
      return normalized;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * SSR-safe React 19 hook returning the synchronized workspace state.
 * Accepts an optional server-fetched snapshot so SSR and client initial render
 * match without flashing empty states on reload.
 */
export function useWorkspaceStore(
  initialState?: Partial<DemoWorkspaceState>
): DemoWorkspaceState {
  const version = useSyncExternalStore(
    subscribeWorkspaceStore,
    getWorkspaceStoreVersion,
    () => -1
  );

  return useMemo<DemoWorkspaceState>(() => {
    if (version < 0 || (stateVersion === 0 && initialState)) {
      return initialState ? normalizeState(initialState) : EMPTY_STATE;
    }
    return ensureMemoryHydrated();
  }, [version, initialState]);
}

/**
 * Subscribes a course or document subpage to the workspace store while
 * seeding SSR + reconciling authoritative server props into client storage.
 */
export function useSyncedCourseWorkspace(
  snapshot: CourseServerSnapshot
): DemoWorkspaceState {
  const {
    enabled = true,
    course,
    documents,
    document,
    flags,
    members,
    docId,
    items,
    slides,
  } = snapshot;

  const syncedSnapshot = useMemo<CourseServerSnapshot>(
    () => ({
      enabled,
      course,
      documents,
      document,
      flags,
      members,
      docId,
      items,
      slides,
    }),
    [enabled, course, documents, document, flags, members, docId, items, slides]
  );

  const initialState = useMemo(
    () => buildInitialStateFromCourseSnapshot(syncedSnapshot),
    [syncedSnapshot]
  );

  const store = useWorkspaceStore(enabled ? initialState : undefined);

  useEffect(() => {
    if (!enabled || syncedSnapshot.course.id === "calc-2") {
      return;
    }
    let active = true;
    if (pendingMutationPromises.size > 0) {
      void flushPendingWorkspaceMutations().then(() => {
        if (active) {
          void syncWorkspaceFromServer();
        }
      });
    } else {
      hydrateCourseSnapshotFromServer(syncedSnapshot);
    }
    return () => {
      active = false;
    };
  }, [enabled, syncedSnapshot]);

  return store;
}

/* ─────────────────────────── Selectors ─────────────────────────── */

export function selectDocumentsByCourseId(
  state: DemoWorkspaceState,
  courseId: string,
  fallbackDocs: readonly CourseDocumentItem[]
): CourseDocumentItem[] {
  const custom = state.customDocuments.filter((d) => d.courseId === courseId);
  const isWorkspaceCourse = state.customCourses.some((c) => c.id === courseId);
  const combined = isWorkspaceCourse ? custom : [...custom, ...fallbackDocs];
  const seen = new Set<string>();
  const result: CourseDocumentItem[] = [];

  for (const doc of combined) {
    if (seen.has(doc.id)) continue;
    seen.add(doc.id);
    const override = state.documentOverrides[doc.id];
    result.push(override ? { ...doc, ...override } : doc);
  }
  return result;
}

export function selectDocumentById(
  state: DemoWorkspaceState,
  courseId: string,
  docId: string,
  fallbackDoc: CourseDocumentItem
): CourseDocumentItem {
  const custom = state.customDocuments.find((d) => d.id === docId);
  const base = custom ?? fallbackDoc;
  const override = state.documentOverrides[docId];
  const merged = override ? { ...base, ...override } : base;
  return merged.courseId === courseId ? merged : { ...merged, courseId };
}

export function selectCourseById(
  state: DemoWorkspaceState,
  courseId: string,
  fallbackCourse: CourseCardItem
): CourseCardItem {
  const custom = state.customCourses.find((c) => c.id === courseId);
  const base = custom ?? fallbackCourse;
  const override = state.courseOverrides[courseId];
  return override ? { ...base, ...override } : base;
}

export function selectAllCourses(state: DemoWorkspaceState): CourseCardItem[] {
  const seen = new Set<string>();
  const result: CourseCardItem[] = [];

  for (const base of state.customCourses) {
    if (seen.has(base.id)) continue;
    seen.add(base.id);
    const override = state.courseOverrides[base.id];
    const merged = override ? { ...base, ...override } : base;
    const liveDocs = selectDocumentsByCourseId(state, merged.id, []);

    if (liveDocs.length > 0) {
      const deckCount = liveDocs.length;
      const slideCount = liveDocs.reduce((sum, d) => sum + d.slideCount, 0);
      const equationCount = liveDocs.reduce(
        (sum, d) => sum + d.equationsTotal,
        0
      );
      const avgReadiness = Math.round(
        liveDocs.reduce((sum, d) => sum + d.readinessScore, 0) / liveDocs.length
      );
      const allPublished = liveDocs.every((d) => d.status === "published");
      result.push({
        ...merged,
        deckCount,
        slideCount,
        equationCount,
        readinessScore: avgReadiness,
        status: allPublished ? "verified" : "reviewing",
        featuredDocId: liveDocs[0].id,
      });
    } else {
      result.push({
        ...merged,
        deckCount: 0,
        slideCount: 0,
        equationCount: 0,
        readinessScore: 0,
        status: "reviewing",
      });
    }
  }

  return result;
}

export function selectInspectionItems(
  state: DemoWorkspaceState,
  docId: string,
  fallbackItems: readonly DocumentInspectionItem[]
): DocumentInspectionItem[] {
  const stored = state.itemsByDocId[docId];
  if (stored && stored.length > 0) {
    // Re-attach cropImageBase64 from server fallback if stripped in localStorage mirror
    const fallbackById = new Map(fallbackItems.map((i) => [i.id, i]));
    return stored.map((item) => {
      if (!item.cropImageBase64) {
        const fb = fallbackById.get(item.id);
        if (fb?.cropImageBase64) {
          return { ...item, cropImageBase64: fb.cropImageBase64 };
        }
      }
      return item;
    });
  }
  return [...fallbackItems];
}

export function selectSlidesByDocId(
  state: DemoWorkspaceState,
  docId: string,
  fallbackSlides: readonly SlideDocument[]
): SlideDocument[] {
  const stored = state.slidesByDocId[docId];
  if (stored && stored.length > 0) return stored;
  return [...fallbackSlides];
}

export function selectFlagsByCourseId(
  state: DemoWorkspaceState,
  courseId: string,
  fallbackFlags: readonly CourseFlagItem[]
): CourseFlagItem[] {
  const stored = state.flagsByCourseId[courseId];
  if (stored) return stored;
  return [...fallbackFlags];
}

export function selectTotalOpenFlags(state: DemoWorkspaceState): number {
  const allCourses = selectAllCourses(state);
  let total = 0;
  for (const course of allCourses) {
    const flags = selectFlagsByCourseId(state, course.id, []);
    total += flags.filter((f) => f.status === "open").length;
  }
  return total;
}

export function selectMembersByCourseId(
  state: DemoWorkspaceState,
  courseId: string,
  fallbackMembers: readonly CourseMemberItem[]
): CourseMemberItem[] {
  const stored = state.membersByCourseId[courseId];
  if (stored) return stored;
  if (fallbackMembers.length > 0) return [...fallbackMembers];
  const customCourse = state.customCourses.find((c) => c.id === courseId);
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
  return [...fallbackMembers];
}

export function selectActiveRemediations(
  state: DemoWorkspaceState
): ActiveRemediationItem[] {
  const courses = selectAllCourses(state);
  if (courses.length === 0) return [];

  const activeCards: ActiveRemediationItem[] = [];
  for (const course of courses) {
    const docs = selectDocumentsByCourseId(state, course.id, []);
    for (const doc of docs) {
      if (doc.status === "published") continue;
      const items = state.itemsByDocId[doc.id] ?? [];
      const hasItems = items.length > 0;
      const totalCount = hasItems
        ? items.length
        : Math.max(1, doc.equationsTotal + doc.imagesTotal);
      const verifiedCount = hasItems
        ? items.filter((item) => item.status === "verified").length
        : Math.min(
            totalCount,
            doc.equationsVerified + doc.imagesWithAltVerified
          );
      const pendingCount = Math.max(0, totalCount - verifiedCount);
      const formulaCount = hasItems
        ? items.filter((item) => isFormulaIssue(item.issueType)).length
        : doc.equationsTotal;
      const itemUnit: "Equations" | "Items" =
        formulaCount >= totalCount / 2 ? "Equations" : "Items";

      activeCards.push({
        id: `rem-${doc.id}`,
        courseId: course.id,
        docId: doc.id,
        courseCode: course.courseCode,
        categoryLabel: `${course.department} • ${doc.weekLabel}`,
        title: doc.title,
        verifiedCount,
        totalCount,
        pendingCount,
        itemUnit,
        iconKind: itemUnit === "Equations" ? "integral" : "shield",
      });

      if (activeCards.length >= 2) {
        return activeCards;
      }
    }
  }

  return activeCards;
}

/* ─────────────────────────── Mutations ─────────────────────────── */

export function addOrJoinCourseInStore(course: CourseCardItem): void {
  const rollbackState = captureStateSnapshot();
  updateState((prev) => {
    if (prev.customCourses.some((c) => c.id === course.id)) {
      return prev;
    }
    return {
      ...prev,
      customCourses: [course, ...prev.customCourses],
    };
  });
  void persistMutationToServer(
    { type: "add_or_join_course", course },
    { syncBack: true, rollbackState }
  );
}

export async function addOrJoinCourseAsync(
  course: CourseCardItem
): Promise<WorkspaceMutationResult> {
  const rollbackState = captureStateSnapshot();
  updateState((prev) => {
    if (prev.customCourses.some((c) => c.id === course.id)) {
      return prev;
    }
    return {
      ...prev,
      customCourses: [course, ...prev.customCourses],
    };
  });
  return persistMutationToServer(
    { type: "add_or_join_course", course },
    { syncBack: true, rollbackState }
  );
}

export async function joinByInviteCodeAsync(
  inviteCode: string,
  role?: CourseRole
): Promise<{ ok: boolean; joinedCourseId?: string; message: string }> {
  const result = await persistMutationToServer(
    { type: "join_by_invite_code", inviteCode, role },
    { syncBack: true }
  );
  if (result.ok && result.joinedCourseId) {
    return { ok: true, joinedCourseId: result.joinedCourseId, message: "Joined" };
  }
  return {
    ok: false,
    message: result.error || `Invite code ${inviteCode} was not found.`,
  };
}

export function updateCourseMetaInStore(
  courseId: string,
  patch: Partial<Pick<CourseCardItem, "inviteCode" | "workspaceMode">>
): Promise<WorkspaceMutationResult> {
  const rollbackState = captureStateSnapshot();
  updateState((prev) => ({
    ...prev,
    courseOverrides: {
      ...prev.courseOverrides,
      [courseId]: {
        ...(prev.courseOverrides[courseId] ?? {}),
        ...patch,
      },
    },
  }));
  return persistMutationToServer(
    { type: "update_course_meta", courseId, patch },
    { syncBack: true, rollbackState }
  );
}

/**
 * Records a real FastAPI-inspected document, its slides[] AST, and its
 * validated issues[] (already persisted on server by POST /api/documents/inspect).
 */
export function recordInspectedDocumentInStore(params: {
  courseId: string;
  document: CourseDocumentItem;
  slides: SlideDocument[];
  items: DocumentInspectionItem[];
}): void {
  updateState((prev) => {
    const nextWithDoc: DemoWorkspaceState = {
      ...prev,
      customDocuments: [
        { ...params.document, courseId: params.courseId },
        ...prev.customDocuments.filter((d) => d.id !== params.document.id),
      ],
      slidesByDocId: {
        ...prev.slidesByDocId,
        [params.document.id]: params.slides,
      },
      itemsByDocId: {
        ...prev.itemsByDocId,
        [params.document.id]: params.items,
      },
    };

    const courseDocs = selectDocumentsByCourseId(
      nextWithDoc,
      params.courseId,
      []
    );
    if (courseDocs.length === 0) return nextWithDoc;

    const totalSlides = courseDocs.reduce((s, d) => s + d.slideCount, 0);
    const totalEquations = courseDocs.reduce((s, d) => s + d.equationsTotal, 0);
    const avgReadiness = Math.round(
      courseDocs.reduce((s, d) => s + d.readinessScore, 0) / courseDocs.length
    );
    const allPublished = courseDocs.every((d) => d.status === "published");
    const firstDocId = courseDocs[0]?.id ?? params.document.id;

    return {
      ...nextWithDoc,
      customCourses: nextWithDoc.customCourses.map((c) =>
        c.id === params.courseId
          ? {
              ...c,
              deckCount: courseDocs.length,
              slideCount: totalSlides,
              equationCount: totalEquations,
              readinessScore: avgReadiness,
              status: allPublished ? "verified" : "reviewing",
              featuredDocId: c.featuredDocId || firstDocId,
            }
          : c
      ),
      courseOverrides: {
        ...nextWithDoc.courseOverrides,
        [params.courseId]: {
          ...(nextWithDoc.courseOverrides[params.courseId] ?? {}),
          deckCount: courseDocs.length,
          slideCount: totalSlides,
          equationCount: totalEquations,
          readinessScore: avgReadiness,
          status: allPublished ? "verified" : "reviewing",
          featuredDocId: firstDocId,
        },
      },
    };
  });
}

export function recordUploadedDocumentInStore(
  courseId: string,
  newDoc: CourseDocumentItem,
  slides: SlideDocument[] = [],
  items?: DocumentInspectionItem[]
): void {
  if (slides.length > 0 || items !== undefined) {
    recordInspectedDocumentInStore({
      courseId,
      document: newDoc,
      slides,
      items: items ?? [],
    });
    return;
  }

  updateState((prev) => ({
    ...prev,
    customDocuments: [
      { ...newDoc, courseId },
      ...prev.customDocuments.filter((d) => d.id !== newDoc.id),
    ],
  }));
}

/** Merges background image drafts into the deck, leaving everything else as it is. */
export function applyImageDraftsInStore(
  docId: string,
  imageDrafts: { total: number; done: number; failed: number },
  updates: readonly { id: string; patch: Partial<DocumentInspectionItem> }[]
): void {
  const patchById = new Map(updates.map((u) => [u.id, u.patch]));
  updateState((prev) => ({
    ...prev,
    customDocuments: prev.customDocuments.map((d) =>
      d.id === docId ? { ...d, imageDrafts } : d
    ),
    itemsByDocId: prev.itemsByDocId[docId]
      ? {
          ...prev.itemsByDocId,
          [docId]: prev.itemsByDocId[docId].map((item) => {
            const patch = patchById.get(item.id);
            return patch ? { ...item, ...patch } : item;
          }),
        }
      : prev.itemsByDocId,
  }));
}

export function deleteDocumentInStore(
  courseId: string,
  docId: string
): Promise<WorkspaceMutationResult> {
  // Not optimistic: a deck should only leave the list once it is really gone
  return persistMutationToServer(
    { type: "delete_document", courseId, docId },
    { syncBack: true }
  );
}

export function updateInspectionItemInStore(params: {
  courseId: string;
  docId: string;
  fallbackDoc: CourseDocumentItem;
  fallbackItems: readonly DocumentInspectionItem[];
  itemId: string;
  patch: Partial<DocumentInspectionItem>;
}): Promise<WorkspaceMutationResult> {
  const { courseId, docId, fallbackDoc, fallbackItems, itemId, patch } = params;
  const rollbackState = captureStateSnapshot();

  updateState((prev) => {
    const currentItems = selectInspectionItems(prev, docId, fallbackItems);
    const nextItems = currentItems.map((item) =>
      item.id === itemId ? { ...item, ...patch } : item
    );

    const currentDoc = selectDocumentById(prev, courseId, docId, fallbackDoc);
    // Keep client-side optimistic readiness aligned 1:1 with worker & server DB (lib/readiness.ts)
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

    let nextFlagsByCourse = prev.flagsByCourseId;
    let openFlags = currentDoc.openFlags;

    if (patch.status === "verified") {
      const existingFlags = selectFlagsByCourseId(
        prev,
        courseId,
        getFlagsByCourseId(courseId)
      );
      const hasMatchingOpen = existingFlags.some(
        (f) => f.issueId === itemId && f.status === "open"
      );
      if (hasMatchingOpen) {
        const updatedFlags = existingFlags.map((f) =>
          f.issueId === itemId && f.status === "open"
            ? {
                ...f,
                status: "resolved" as const,
                resolvedBy: patch.verifiedBy ?? "Teaching Assistant",
                resolutionNote:
                  "Verified in Side-by-Side Review and synced to Accessible HTML5 Reader.",
              }
            : f
        );
        nextFlagsByCourse = {
          ...prev.flagsByCourseId,
          [courseId]: updatedFlags,
        };
        openFlags = updatedFlags.filter(
          (f) => f.documentId === docId && f.status === "open"
        ).length;
      }
    }

    return {
      ...prev,
      itemsByDocId: {
        ...prev.itemsByDocId,
        [docId]: nextItems,
      },
      documentOverrides: {
        ...prev.documentOverrides,
        [docId]: {
          ...(prev.documentOverrides[docId] ?? {}),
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
  });

  return persistMutationToServer(
    {
      type: "update_inspection_item",
      courseId,
      docId,
      itemId,
      patch,
    },
    { rollbackState }
  );
}

export function syncPublishedDocumentFromServer(params: {
  courseId: string;
  docId: string;
  fallbackDoc: CourseDocumentItem;
  versionNumber?: number;
  serverState?: Partial<DemoWorkspaceState>;
}): void {
  if (params.serverState) {
    writeState(normalizeState(params.serverState));
    return;
  }
  updateState((prev) => {
    const currentDoc = selectDocumentById(
      prev,
      params.courseId,
      params.docId,
      params.fallbackDoc
    );
    const nextVersion =
      params.versionNumber ?? (currentDoc.publishedVersion ?? 0) + 1;
    return {
      ...prev,
      documentOverrides: {
        ...prev.documentOverrides,
        [params.docId]: {
          ...(prev.documentOverrides[params.docId] ?? {}),
          status: "published",
          publishedVersion: nextVersion,
          readinessScore: 100,
          equationsVerified: currentDoc.equationsTotal,
          updatedAt: "Just published",
        },
      },
    };
  });
}

export async function publishDocumentInStore(
  courseId: string,
  docId: string,
  fallbackDoc: CourseDocumentItem
): Promise<{ ok: boolean; error?: string }> {
  const res = await persistMutationToServer(
    { type: "publish_document", courseId, docId },
    { syncBack: true }
  );
  if (!res.ok) {
    return res;
  }
  if (!res.state) {
    syncPublishedDocumentFromServer({
      courseId,
      docId,
      fallbackDoc,
    });
  }
  return res;
}

export function submitStudentFlagInStore(params: {
  courseId: string;
  doc: CourseDocumentItem;
  fallbackItems: readonly DocumentInspectionItem[];
  item: DocumentInspectionItem;
  category: ReaderReportCategory;
  categoryLabel: string;
  note: string;
  reportedBy: string;
}): Promise<WorkspaceMutationResult> {
  const {
    courseId,
    doc,
    fallbackItems,
    item,
    category,
    categoryLabel,
    note,
    reportedBy,
  } = params;
  const rollbackState = captureStateSnapshot();

  updateState((prev) => {
    const currentItems = selectInspectionItems(prev, doc.id, fallbackItems);
    const formattedNote = `Student flag (${reportedBy} • ${categoryLabel}): ${note}`;

    const nextItems = currentItems.map((entry) =>
      entry.id === item.id
        ? {
            ...entry,
            status: "flagged_by_student" as const,
            flagNote: formattedNote,
          }
        : entry
    );

    const existingFlags = selectFlagsByCourseId(
      prev,
      courseId,
      getFlagsByCourseId(courseId)
    );

    const wcagRef: "1.1.1" | "1.3.1" | "1.3.2" =
      category === "math_readout_issue"
        ? "1.3.1"
        : category === "unclear_alt"
          ? "1.1.1"
          : "1.3.2";

    const newFlag: CourseFlagItem = {
      id: `flag-${doc.id}-${item.slideNumber}-${Date.now().toString().slice(-4)}`,
      courseId,
      documentId: doc.id,
      docWeekLabel: doc.weekLabel,
      docTitle: doc.title,
      issueId: item.id,
      slideNumber: item.slideNumber,
      slideTitle: item.slideTitle,
      category,
      wcagRef,
      isFormula: isFormulaIssue(item.issueType),
      latexOrText: item.latexOrText,
      studentNote: note,
      reportedBy,
      reportedAt: "Just now",
      status: "open",
    };

    const nextFlags = [newFlag, ...existingFlags];
    const docOpenFlags = nextFlags.filter(
      (f) => f.documentId === doc.id && f.status === "open"
    ).length;

    return {
      ...prev,
      itemsByDocId: {
        ...prev.itemsByDocId,
        [doc.id]: nextItems,
      },
      flagsByCourseId: {
        ...prev.flagsByCourseId,
        [courseId]: nextFlags,
      },
      documentOverrides: {
        ...prev.documentOverrides,
        [doc.id]: {
          ...(prev.documentOverrides[doc.id] ?? {}),
          openFlags: docOpenFlags,
        },
      },
    };
  });

  return persistMutationToServer(
    {
      type: "submit_student_flag",
      courseId,
      docId: doc.id,
      itemId: item.id,
      category,
      categoryLabel,
      note,
      reportedBy,
    },
    { syncBack: true, rollbackState }
  );
}

export async function toggleCourseFlagStatusInStore(params: {
  courseId: string;
  fallbackFlags: readonly CourseFlagItem[];
  flagId: string;
  resolvedBy: string;
}): Promise<WorkspaceMutationResult & { updatedTarget: CourseFlagItem | null }> {
  const { courseId, fallbackFlags, flagId, resolvedBy } = params;
  const rollbackState = captureStateSnapshot();
  let updatedTarget: CourseFlagItem | null = null;

  updateState((prev) => {
    const existingFlags = selectFlagsByCourseId(prev, courseId, fallbackFlags);
    const target = existingFlags.find((f) => f.id === flagId);
    if (!target) return prev;

    const nextStatus: "open" | "resolved" =
      target.status === "open" ? "resolved" : "open";

    const nextFlags = existingFlags.map((flag) => {
      if (flag.id !== flagId) return flag;
      const next: CourseFlagItem = {
        ...flag,
        status: nextStatus,
        resolvedBy: nextStatus === "resolved" ? resolvedBy : undefined,
        resolutionNote:
          nextStatus === "resolved"
            ? "Verified in triage queue and synced to Accessible HTML5 Reader."
            : undefined,
      };
      updatedTarget = next;
      return next;
    });

    const docItems = selectInspectionItems(
      prev,
      target.documentId,
      getDocumentInspectionItems(target.documentId)
    );
    const nextDocItems = docItems.map((entry) => {
      if (entry.id !== target.issueId) return entry;
      if (nextStatus === "resolved") {
        return {
          ...entry,
          status: "verified" as const,
          verifiedBy: resolvedBy,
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

    return {
      ...prev,
      flagsByCourseId: {
        ...prev.flagsByCourseId,
        [courseId]: nextFlags,
      },
      itemsByDocId: {
        ...prev.itemsByDocId,
        [target.documentId]: nextDocItems,
      },
      documentOverrides: {
        ...prev.documentOverrides,
        [target.documentId]: {
          ...(prev.documentOverrides[target.documentId] ?? {}),
          openFlags: docOpenFlags,
        },
      },
    };
  });

  const result = await persistMutationToServer(
    {
      type: "toggle_course_flag",
      courseId,
      flagId,
      resolvedBy,
    },
    { syncBack: true, rollbackState }
  );

  return {
    ...result,
    updatedTarget: result.ok ? updatedTarget : null,
  };
}

export function addCourseMemberInStore(
  courseId: string,
  member: CourseMemberItem
): Promise<WorkspaceMutationResult> {
  const rollbackState = captureStateSnapshot();
  updateState((prev) => {
    const existing = selectMembersByCourseId(
      prev,
      courseId,
      getMembersByCourseId(courseId)
    );
    return {
      ...prev,
      membersByCourseId: {
        ...prev.membersByCourseId,
        [courseId]: [member, ...existing],
      },
    };
  });

  return persistMutationToServer(
    { type: "add_member", courseId, member },
    { syncBack: true, rollbackState }
  );
}

export function updateCourseMemberRoleInStore(
  courseId: string,
  memberId: string,
  role: CourseRole
): Promise<WorkspaceMutationResult> {
  const rollbackState = captureStateSnapshot();
  updateState((prev) => {
    const existing = selectMembersByCourseId(
      prev,
      courseId,
      getMembersByCourseId(courseId)
    );
    return {
      ...prev,
      membersByCourseId: {
        ...prev.membersByCourseId,
        [courseId]: existing.map((m) =>
          m.id === memberId
            ? { ...m, role, permissionSummary: getRolePermissionSummary(role) }
            : m
        ),
      },
    };
  });

  return persistMutationToServer(
    {
      type: "update_member_role",
      courseId,
      memberId,
      role,
    },
    { syncBack: true, rollbackState }
  );
}

export function removeCourseMemberInStore(
  courseId: string,
  memberId: string
): Promise<WorkspaceMutationResult> {
  const rollbackState = captureStateSnapshot();
  updateState((prev) => {
    const existing = selectMembersByCourseId(
      prev,
      courseId,
      getMembersByCourseId(courseId)
    );
    return {
      ...prev,
      membersByCourseId: {
        ...prev.membersByCourseId,
        [courseId]: existing.filter((m) => m.id !== memberId),
      },
    };
  });

  return persistMutationToServer(
    { type: "remove_member", courseId, memberId },
    { syncBack: true, rollbackState }
  );
}

export function resetDemoWorkspaceStore(options?: {
  resetTour?: boolean;
}): Promise<WorkspaceMutationResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: true });
  }
  const rollbackState = captureStateSnapshot();
  memoryState = EMPTY_STATE;
  stateVersion += 1;
  try {
    window.localStorage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    if (options?.resetTour) {
      window.localStorage.removeItem("equadoc_tour_progress_v1");
      window.localStorage.removeItem("equadoc_tour_progress_v2");
    }
    window.dispatchEvent(new Event(WORKSPACE_STORE_EVENT));
  } catch {
    // Ignore
  }
  return persistMutationToServer(
    { type: "reset_all" },
    { syncBack: true, rollbackState }
  );
}

export async function loadFullDemoWorkspace(): Promise<{
  state: DemoWorkspaceState;
  mode: string;
}> {
  const res = await fetch("/api/workspace/demo", {
    method: "POST",
  });
  const payload = (await res.json()) as {
    ok?: boolean;
    mode?: string;
    state?: Partial<DemoWorkspaceState>;
    error?: string;
  };
  if (!res.ok || !payload.state) {
    throw new Error(payload.error || "Could not load the full demo workspace.");
  }
  const normalized = normalizeState(payload.state);
  writeState(normalized);
  return {
    state: normalized,
    mode: payload.mode ?? "live_worker",
  };
}

export function getCourseModeOverride(
  state: DemoWorkspaceState,
  courseId: string,
  fallbackMode: WorkspaceMode
): WorkspaceMode {
  return state.courseOverrides[courseId]?.workspaceMode ?? fallbackMode;
}
