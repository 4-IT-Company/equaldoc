"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  applyImageDraftsInStore,
  recordInspectedDocumentInStore,
} from "@/lib/demo-store";
import type {
  CourseDocumentItem,
  DocumentInspectionItem,
} from "@/lib/mock-data";
import type { SlideDocument } from "@/types/worker";

/**
 * Uploads that keep running while the person uses the rest of the site. Jobs live in this
 * module, so moving between pages does not stop them. Every percentage is a real count:
 * bytes sent, then pictures described.
 */

export type UploadPhase =
  | "uploading"
  | "reading"
  | "describing"
  | "waiting"
  | "paused"
  | "failed";

export interface UploadJob {
  /** The deck's document id. */
  id: string;
  courseId: string;
  title: string;
  fileType: "pptx" | "pdf";
  phase: UploadPhase;
  /** 0-100, or null while the step has no countable progress. */
  percent: number | null;
  /** What is happening, in words. */
  label: string;
  /** The deck is saved and can be opened. */
  ready: boolean;
}

export interface UploadRequest {
  courseId: string;
  courseCode: string;
  title: string;
  fileType: "pptx" | "pdf";
  file: File;
  uploaderName: string;
  workspaceMode: "classroom_official" | "private_accommodation";
}

interface Snapshot {
  jobs: readonly UploadJob[];
  /** Read out by screen readers: a step started, finished or failed. */
  announcement: string;
}

const EMPTY: Snapshot = { jobs: [], announcement: "" };
let snapshot: Snapshot = EMPTY;
const listeners = new Set<() => void>();
const requests = new Map<string, UploadRequest>();
const cancels = new Map<string, () => void>();
const drafting = new Set<string>();

function emit(next: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

function patchJob(id: string, patch: Partial<UploadJob>, announcement?: string): void {
  emit({
    jobs: snapshot.jobs.map((job) => (job.id === id ? { ...job, ...patch } : job)),
    ...(announcement ? { announcement } : {}),
  });
}

function putJob(job: UploadJob, announcement?: string): void {
  emit({
    jobs: [job, ...snapshot.jobs.filter((j) => j.id !== job.id)],
    ...(announcement ? { announcement } : {}),
  });
}

function removeJob(id: string, announcement?: string): void {
  requests.delete(id);
  cancels.delete(id);
  emit({
    jobs: snapshot.jobs.filter((job) => job.id !== id),
    ...(announcement ? { announcement } : {}),
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUploadJobs(): Snapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => EMPTY
  );
}

/** Closing the tab would lose the file only while it is still being sent or read. */
function warnBeforeLeaving(event: BeforeUnloadEvent): void {
  if (snapshot.jobs.some((j) => j.phase === "uploading" || j.phase === "reading")) {
    event.preventDefault();
  }
}

export function useUploadLeaveWarning(): void {
  useEffect(() => {
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, []);
}

const CONTENT_TYPES = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
} as const;

class UploadError extends Error {}

/** XMLHttpRequest because fetch cannot report how much of the file was sent. */
function sendFile(
  id: string,
  signedUrl: string,
  file: File,
  contentType: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    cancels.set(id, () => xhr.abort());
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("content-type", contentType);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const percent = Math.round((event.loaded / event.total) * 100);
      patchJob(id, { percent, label: `Uploading, ${percent}%` });
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new UploadError("The file could not be uploaded. Please try again."));
    xhr.onerror = () =>
      reject(new UploadError("The connection dropped during the upload. Please try again."));
    xhr.onabort = () => reject(new UploadError("cancelled"));
    xhr.send(file);
  });
}

async function run(id: string, request: UploadRequest): Promise<void> {
  const { courseId, title, file, fileType } = request;
  try {
    const urlRes = await fetch("/api/documents/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId,
        documentId: id,
        fileName: file.name,
        fileSize: file.size,
      }),
    });
    const target = (await urlRes.json().catch(() => ({}))) as {
      mode?: string;
      storagePath?: string;
      signedUrl?: string;
      error?: string;
    };
    if (!urlRes.ok) {
      throw new UploadError(target.error || "The upload could not start. Please try again.");
    }

    const fields = {
      courseId,
      courseCode: request.courseCode,
      documentId: id,
      title,
      uploaderName: request.uploaderName,
      workspaceMode: request.workspaceMode,
    };
    let init: RequestInit;
    if (target.signedUrl && target.storagePath) {
      await sendFile(id, target.signedUrl, file, file.type || CONTENT_TYPES[fileType]);
      init = {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          fileName: file.name,
          storagePath: target.storagePath,
        }),
      };
    } else {
      const form = new FormData();
      form.append("file", file, file.name);
      for (const [key, value] of Object.entries(fields)) form.append(key, value);
      init = { body: form };
    }

    cancels.delete(id);
    patchJob(id, { phase: "reading", percent: null, label: "Reading slides" });
    const res = await fetch("/api/documents/inspect", { method: "POST", ...init });
    const payload = (await res.json().catch(() => ({}))) as {
      document?: CourseDocumentItem;
      slides?: SlideDocument[];
      items?: DocumentInspectionItem[];
      error?: string;
    };
    if (!res.ok || !payload.document) {
      throw new UploadError(
        payload.error || "The deck could not be processed. Please try again."
      );
    }

    requests.delete(id);
    recordInspectedDocumentInStore({
      courseId,
      document: payload.document,
      slides: payload.slides ?? [],
      items: payload.items ?? [],
    });
    const drafts = payload.document.imageDrafts;
    if (drafts && drafts.done < drafts.total) {
      patchJob(id, { ready: true });
      emit({
        announcement: `${title} is ready to open. Image descriptions are still being written.`,
      });
      void describeImages({ id, courseId, title, fileType, drafts });
    } else {
      removeJob(id, `${title} is ready to open.`);
    }
  } catch (err) {
    cancels.delete(id);
    const message =
      err instanceof UploadError
        ? err.message
        : "The connection dropped. Please try again.";
    if (message === "cancelled") {
      removeJob(id, `Upload of ${title} cancelled.`);
      return;
    }
    patchJob(
      id,
      { phase: "failed", percent: null, label: message },
      `${title} was not uploaded. ${message}`
    );
  }
}

export function startUpload(request: UploadRequest): string {
  const id = crypto.randomUUID();
  requests.set(id, request);
  putJob(
    {
      id,
      courseId: request.courseId,
      title: request.title,
      fileType: request.fileType,
      phase: "uploading",
      percent: 0,
      label: "Uploading, 0%",
      ready: false,
    },
    `Uploading ${request.title}.`
  );
  void run(id, request);
  return id;
}

export function retryUpload(id: string): void {
  const request = requests.get(id);
  if (!request) return;
  patchJob(
    id,
    { phase: "uploading", percent: 0, label: "Uploading, 0%" },
    `Uploading ${request.title} again.`
  );
  void run(id, request);
}

/** Stops an upload that is still being sent, or clears one that failed. */
export function cancelUpload(id: string): void {
  const cancel = cancels.get(id);
  if (cancel) cancel();
  else removeJob(id);
}

const wait = (seconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));

export interface DescribeRequest {
  id: string;
  courseId: string;
  title: string;
  fileType: "pptx" | "pdf";
  drafts: { total: number; done: number; failed: number };
  /** Also try again the pictures the AI could not describe. */
  retryFailed?: boolean;
}

/** Writes the deck's missing image descriptions in small batches until none are pending. */
export async function describeImages(request: DescribeRequest): Promise<void> {
  const { id, courseId, title, fileType } = request;
  if (drafting.has(id)) return;
  drafting.add(id);

  const progress = (done: number, total: number): Partial<UploadJob> => ({
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
    label: `Describing images, ${done} of ${total}`,
  });
  const start = request.retryFailed
    ? request.drafts.done - request.drafts.failed
    : request.drafts.done;
  putJob({
    id,
    courseId,
    title,
    fileType,
    phase: "describing",
    percent: 0,
    label: "",
    ready: true,
    ...progress(start, request.drafts.total),
  });

  let retryFailed = request.retryFailed === true;
  let errors = 0;
  try {
    // The job row disappears when the deck is deleted, which ends the loop
    while (snapshot.jobs.some((job) => job.id === id)) {
      const res = await fetch("/api/documents/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docId: id, retryFailed }),
      }).catch(() => null);

      if (!res?.ok) {
        if (res && res.status < 500) {
          removeJob(id);
          return;
        }
        errors += 1;
        if (errors >= 3) {
          patchJob(
            id,
            {
              phase: "paused",
              label: "Image descriptions stopped. The deck itself is ready.",
            },
            `Image descriptions for ${title} stopped. The deck is ready to open.`
          );
          return;
        }
        await wait(5 * errors);
        continue;
      }

      errors = 0;
      retryFailed = false;
      const data = (await res.json()) as {
        total: number;
        done: number;
        failed: number;
        updates: { id: string; patch: Partial<DocumentInspectionItem> }[];
        retryAfterSeconds: number | null;
        dailyLimitReached: boolean;
      };
      applyImageDraftsInStore(
        id,
        { total: data.total, done: data.done, failed: data.failed },
        data.updates
      );

      if (data.done >= data.total) {
        removeJob(
          id,
          data.failed > 0
            ? `${title}: ${data.total - data.failed} of ${data.total} image descriptions are ready to check. The rest need to be written by hand.`
            : `${title}: all image descriptions are ready to check.`
        );
        return;
      }
      if (data.dailyLimitReached) {
        patchJob(
          id,
          {
            ...progress(data.done, data.total),
            phase: "paused",
            label: `${data.done} of ${data.total} images described. Today's AI limit is used up; you can write the rest yourself or continue tomorrow.`,
          },
          `Image descriptions for ${title} paused. Today's AI limit is used up.`
        );
        return;
      }
      if (data.retryAfterSeconds) {
        patchJob(id, {
          ...progress(data.done, data.total),
          phase: "waiting",
          label: `Described ${data.done} of ${data.total} images. Waiting for the AI service`,
        });
        await wait(data.retryAfterSeconds);
      }
      patchJob(id, { phase: "describing", ...progress(data.done, data.total) });
    }
  } finally {
    drafting.delete(id);
  }
}

/** Continues unfinished descriptions when a course or deck is opened again. */
export function useResumeImageDrafts(
  documents: readonly CourseDocumentItem[],
  enabled: boolean
): void {
  useEffect(() => {
    if (!enabled) return;
    for (const doc of documents) {
      const drafts = doc.imageDrafts;
      if (!drafts || drafts.done >= drafts.total) continue;
      // A paused job waits for the person to continue it
      if (snapshot.jobs.some((job) => job.id === doc.id)) continue;
      void describeImages({
        id: doc.id,
        courseId: doc.courseId,
        title: doc.title,
        fileType: doc.fileType,
        drafts,
      });
    }
  }, [documents, enabled]);
}

/** Forgets a deck's background work, for example after it was deleted. */
export function dropJob(id: string): void {
  if (snapshot.jobs.some((job) => job.id === id)) removeJob(id);
}
