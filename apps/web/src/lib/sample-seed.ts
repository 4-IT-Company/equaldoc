"use client";

import type { DemoSession } from "@/lib/demo-auth";
import {
  addOrJoinCourseAsync,
  publishDocumentInStore,
  recordInspectedDocumentInStore,
} from "@/lib/demo-store";
import type {
  CourseCardItem,
  CourseDocumentItem,
  DocumentInspectionItem,
} from "@/lib/mock-data";
import { RSA_SAMPLE } from "@/lib/rsa-sample-review";
import type { SlideDocument } from "@/types/worker";

export const SAMPLE_STARTER_COURSE_TEMPLATE: CourseCardItem = {
  id: "calc-2",
  courseCode: "MA1201",
  shortCode: "MA12",
  courseName: "Calculus II: Definite Integrals & Polar Coordinates",
  department: "Mathematics",
  coordinator: "Dr. Hendra Pratama",
  assistantCount: 1,
  workspaceMode: "classroom_official",
  inviteCode: "CALC26",
  deckCount: 0,
  slideCount: 0,
  equationCount: 0,
  readinessScore: 0,
  status: "reviewing",
  previewKind: "calculus",
  previewLatex: String.raw`\int_{0}^{1} 3x\,dx + \int_{1}^{2} (4 - x^2)\,dx = \frac{19}{6}`,
  featuredDocId: "",
};

export interface SeedSamplePptxOptions {
  /** Existing course to seed 1 .pptx into; if omitted, creates MA1201 starter course first. */
  existingCourse?: CourseCardItem | null;
  session: DemoSession;
  /** Current number of decks inside the target course (used for clean Week / Deck titles). */
  existingDeckCount?: number;
  /** When true (e.g. Student Reader joining CALC26), marks the seeded deck published so Reader is immediately accessible. */
  autoPublishForStudent?: boolean;
  /** Optional custom starter course (e.g. LIN26). */
  starterCourseOverride?: CourseCardItem;
}

export interface SeedSamplePptxResult {
  course: CourseCardItem;
  document: CourseDocumentItem;
  mode: "live_worker" | "offline_fallback";
}

/**
 * Adds strictly 1 starter course (if none provided) + 1 real .pptx deck
 * (the RSA sample lesson) inspected via POST /api/documents/inspect
 * (live FastAPI OpenXML + Temml, or deterministic offline fallback if port 8000 is off).
 */
export async function seedOneSamplePptxDeck(
  options: SeedSamplePptxOptions
): Promise<SeedSamplePptxResult> {
  const {
    existingCourse,
    session,
    existingDeckCount = 0,
    autoPublishForStudent = false,
    starterCourseOverride,
  } = options;

  const starterTemplate = starterCourseOverride ?? SAMPLE_STARTER_COURSE_TEMPLATE;
  const generatedCourseId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : starterTemplate.id;

      const targetCourse: CourseCardItem = existingCourse
    ? existingCourse
    : {
        ...starterTemplate,
        id: generatedCourseId,
        workspaceMode:
          session.role === "volunteer" || session.role === "student"
            ? "private_accommodation"
            : starterTemplate.workspaceMode,
        coordinator:
          session.role === "lecturer" || session.role === "assistant"
            ? session.user.full_name
            : starterTemplate.coordinator,
        createdBy: session.user.id,
      };

  if (!existingCourse) {
    const createRes = await addOrJoinCourseAsync(targetCourse);
    if (!createRes.ok) {
      throw new Error(
        createRes.error || "Failed to create sample course in Supabase."
      );
    }
  }

  let sampleFile: File;
  try {
    const sampleRes = await fetch("/api/documents/sample?type=pptx", {
      cache: "no-store",
    });
    if (!sampleRes.ok) {
      throw new Error("Sample artifact endpoint returned non-OK status");
    }
    const blob = await sampleRes.blob();
    sampleFile = new File([blob], RSA_SAMPLE.pptx, {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });
  } catch {
    // Allow inspect route's offline fallback to construct the 1-PPTX deck cleanly
    sampleFile = new File(
      [new Uint8Array([80, 75, 3, 4])],
      RSA_SAMPLE.pptx,
      {
        type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      }
    );
  }

  const nextDeckNumber = existingDeckCount + 1;
  const deckTitle =
    nextDeckNumber === 1
      ? `Sample: ${RSA_SAMPLE.title}`
      : `Sample ${nextDeckNumber}: ${RSA_SAMPLE.title}`;

  const formData = new FormData();
  formData.append("file", sampleFile, sampleFile.name);
  formData.append("fileName", sampleFile.name);
  formData.append("courseId", targetCourse.id);
  formData.append("title", deckTitle);
  formData.append("uploaderName", session.user.full_name);
  formData.append("workspaceMode", targetCourse.workspaceMode);
  formData.append("allowOfflineFallback", "true");
  if (!autoPublishForStudent) formData.append("sampleReview", "true");

  const inspectRes = await fetch("/api/documents/inspect", {
    method: "POST",
    body: formData,
  });

  const payload = (await inspectRes.json()) as {
    mode?: "live_worker" | "offline_fallback";
    document?: CourseDocumentItem;
    slides?: SlideDocument[];
    items?: DocumentInspectionItem[];
    error?: string;
  };

  if (!inspectRes.ok || !payload.document || !payload.items) {
    throw new Error(payload.error || "Failed to add sample .pptx deck.");
  }

  const finalItems: DocumentInspectionItem[] = autoPublishForStudent
    ? payload.items.map((item) => ({
        ...item,
        status: "verified" as const,
        verifiedBy: targetCourse.coordinator,
      }))
    : payload.items;

  recordInspectedDocumentInStore({
    courseId: targetCourse.id,
    document: payload.document,
    slides: payload.slides ?? [],
    items: finalItems,
  });

  let finalDocument = payload.document;
  if (autoPublishForStudent) {
    await publishDocumentInStore(
      targetCourse.id,
      payload.document.id,
      payload.document
    );
    finalDocument = {
      ...payload.document,
      status: "published",
      readinessScore: 100,
      equationsVerified: payload.document.equationsTotal,
      updatedAt: "Just published",
    };
  }

  return {
    course: {
      ...targetCourse,
      featuredDocId: finalDocument.id,
    },
    document: finalDocument,
    mode: payload.mode ?? "live_worker",
  };
}
