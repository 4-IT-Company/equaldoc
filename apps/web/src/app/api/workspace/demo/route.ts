import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DEMO_ACCOUNTS } from "@/lib/demo-auth";
import {
  getRolePermissionSummary,
  type CourseCardItem,
  type CourseFlagItem,
  type CourseMemberItem,
  type DocumentInspectionItem,
} from "@/lib/mock-data";
import {
  applyServerWorkspaceMutation,
  buildDocumentFromWorkerInspection,
  buildFallbackSamplePptxInspection,
  getServerWorkspaceSnapshot,
  mapWorkerIssueToItem,
  saveInspectedDocumentToServerDb,
} from "@/lib/server-db";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { seedFullDemoWorkspaceInSupabase } from "@/lib/supabase/workspace-repo";
import {
  RSA_SAMPLE,
  SMART_CITY_SAMPLE,
  reviewRsaSampleItems,
  reviewSmartCityItems,
} from "@/lib/rsa-sample-review";
import { compileLatexToMathML } from "@/lib/temml";
import { inspectDocumentWithWorker } from "@/lib/worker-client";
import { isFormulaIssue } from "@/types/database";
import type { InspectionResult, SlideDocument } from "@/types/worker";

export const maxDuration = 60;

function locateSample(fileName: string): string | null {
  const candidates = [
    path.resolve(process.cwd(), "samples", fileName),
    path.resolve(process.cwd(), "apps", "web", "samples", fileName),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function locateSamplePptxPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "samples", "synthetic_stem_demo.pptx"),
    path.resolve(
      process.cwd(),
      "..",
      "..",
      "evidence",
      "pilot-formula",
      "artifacts",
      "synthetic_stem_demo.pptx"
    ),
    path.resolve(
      process.cwd(),
      "evidence",
      "pilot-formula",
      "artifacts",
      "synthetic_stem_demo.pptx"
    ),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function buildMappedItemsForDoc(
  documentId: string,
  inspection: InspectionResult
): DocumentInspectionItem[] {
  const slidesByIndex = new Map<number, SlideDocument>();
  for (const slide of inspection.slides) {
    slidesByIndex.set(slide.slide_index, slide);
  }

  return inspection.issues.map((issue) => {
    if (isFormulaIssue(issue.issue_type)) {
      const draftLatex = (issue.draft_latex || "").trim();
      const isBlock = issue.region_meta.display_mode !== "inline";
      const compiled = compileLatexToMathML(draftLatex, {
        displayMode: isBlock,
        annotate: true,
      });
      return mapWorkerIssueToItem({
        documentId,
        issue,
        slidesByIndex,
        validatedLatex: draftLatex,
        temmlCompilePassed: compiled.valid,
        needsManualEdit: issue.needs_manual_edit || !compiled.valid,
        retriedViaWorker: false,
      });
    }

    return mapWorkerIssueToItem({
      documentId,
      issue,
      slidesByIndex,
      temmlCompilePassed: true,
      needsManualEdit: issue.needs_manual_edit,
      retriedViaWorker: false,
    });
  });
}

function deriveInitials(fullName: string): string {
  return fullName
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * POST /api/workspace/demo
 * Seeds a complete, realistic multi-user demo workspace directly into
 * Supabase PostgreSQL + Private Storage (or local JSON fallback):
 * - 3 courses (`MA1201` and `SC1001` Official Classrooms & `IF3120` Private Accommodation)
 * - 5 real `.pptx` decks (In-Review + Published) with OpenXML & Temml MathML
 * - All 4 collaborator roles (Lecturer, Teaching Assistant, Volunteer, Student)
 * - 1 Open + 1 Resolved student flag in the triage queue
 */
export async function POST() {
  try {
    const supabaseConfigured = isSupabaseServerConfigured();
    let userId: string | null = null;
    let userEmail = "demo@equadoc.app";
    let userFullName = "Evan Christian Nainggolan";

    if (supabaseConfigured) {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json(
          { error: "Authentication required" },
          { status: 401 }
        );
      }
      userId = user.id;
      userEmail = (user.email || userEmail).toLowerCase();
      userFullName =
        (typeof user.user_metadata?.full_name === "string" &&
          user.user_metadata.full_name.trim()) ||
        userEmail.split("@")[0] ||
        userFullName;
    }

    const existing = await getServerWorkspaceSnapshot(userId);
    const existingCalc = existing.customCourses.find(
      (c) => c.courseCode === "MA1201"
    );
    const existingCryp = existing.customCourses.find(
      (c) => c.courseCode === "IF3120"
    );
    const existingCity = existing.customCourses.find(
      (c) => c.courseCode === "SC1001"
    );

    // Prevent duplicate re-seeding if every demo course already contains decks
    if (
      existingCalc &&
      existingCryp &&
      existingCity &&
      existing.customDocuments.some((d) => d.courseId === existingCity.id) &&
      existing.customDocuments.some((d) => d.courseId === existingCalc.id) &&
      existing.customDocuments.some((d) => d.courseId === existingCryp.id)
    ) {
      return NextResponse.json(
        {
          ok: true,
          mode: "already_seeded",
          state: existing,
        },
        { status: 200 }
      );
    }

    const calcCourseId = existingCalc?.id ?? randomUUID();
    const crypCourseId = existingCryp?.id ?? randomUUID();
    const cityCourseId = existingCity?.id ?? randomUUID();

    const slideSpecificAltText = (item: DocumentInspectionItem): string => {
      if (
        item.slideNumber === 9 ||
        item.slideTitle.toLowerCase().includes("iot") ||
        item.contextCaption.toLowerCase().includes("iot")
      ) {
        return "Embedded IoT telemetry architecture flowchart showing a DHT22 Sensor sending data to an MQTT Broker, which forwards readings to a FastAPI Ingest service.";
      }
      return `Verified STEM diagram on Slide ${item.slideNumber} illustrating labeled coordinate axes and key values.`;
    };

    // Calibrate Week 1 In-Review items: keep ONLY 2 blocking equations + 1 pending figure
    // so live video recording can verify 2x and unlock Publish cleanly on camera!
    const calibrateWeek1Items = (
      rawItems: DocumentInspectionItem[]
    ): DocumentInspectionItem[] => {
      let pendingFormulaSeen = 0;
      let pendingVisualSeen = 0;

      return rawItems.map((item) => {
        if (isFormulaIssue(item.issueType)) {
          if (pendingFormulaSeen === 0) {
            pendingFormulaSeen += 1;
            return { ...item, status: "pending_review" as const };
          }
          if (pendingFormulaSeen === 1) {
            pendingFormulaSeen += 1;
            return {
              ...item,
              status: "flagged_by_student" as const,
              flagNote:
                "Student flag (Rayka Dharma Pranandita • Math Readout): Screen reader pauses briefly between the integral bounds and squared term; please verify MathML grouping.",
            };
          }
          return {
            ...item,
            status: "verified" as const,
            verifiedBy: "Evan Christian Nainggolan (TA)",
          };
        }

        if (item.suggestedDecorative) {
          return {
            ...item,
            isDecorative: true,
            latexOrText: "Repeated slide accent graphic (marked decorative).",
            status: "verified" as const,
            verifiedBy: "Evan Christian Nainggolan (TA)",
          };
        }

        if (item.issueType !== "missing_title" && pendingVisualSeen === 0) {
          pendingVisualSeen += 1;
          return {
            ...item,
            latexOrText: item.latexOrText.includes("awaiting description")
              ? `Diagram on Slide ${item.slideNumber} showing coordinate curves awaiting final review.`
              : item.latexOrText,
            status: "pending_review" as const,
          };
        }

        return {
          ...item,
          latexOrText: item.latexOrText.includes("awaiting description")
            ? slideSpecificAltText(item)
            : item.latexOrText,
          status: "verified" as const,
          verifiedBy: "Evan Christian Nainggolan (TA)",
        };
      });
    };

    const preparePublishedItems = (
      rawItems: DocumentInspectionItem[],
      reviewerName: string
    ): DocumentInspectionItem[] =>
      rawItems.map((item) => {
        if (isFormulaIssue(item.issueType) || item.issueType === "missing_title") {
          return { ...item, status: "verified" as const, verifiedBy: reviewerName };
        }
        if (item.suggestedDecorative) {
          return {
            ...item,
            isDecorative: true,
            latexOrText: "Repeated slide accent graphic (marked decorative).",
            status: "verified" as const,
            verifiedBy: reviewerName,
          };
        }
        return {
          ...item,
          latexOrText: item.latexOrText.includes("awaiting description")
            ? slideSpecificAltText(item)
            : item.latexOrText,
          status: "verified" as const,
          verifiedBy: reviewerName,
        };
      });

    // Inspect the real STEM sample .pptx once (falling back cleanly if worker port 8000 is offline)
    const samplePptxPath = locateSamplePptxPath();
    const fileBuffer = samplePptxPath
      ? fs.readFileSync(/* turbopackIgnore: true */ samplePptxPath)
      : undefined;
    const contentType =
      "application/vnd.openxmlformats-officedocument.presentationml.presentation";

    const doc1Id = randomUUID();
    const doc2Id = randomUUID();
    const doc3Id = randomUUID();
    const doc4Id = randomUUID();
    const doc5Id = randomUUID();

    let baseInspection: InspectionResult;
    let inspectionMode: "live_worker" | "offline_fallback" = "offline_fallback";

    if (fileBuffer) {
      try {
        const blob = new Blob([fileBuffer], { type: contentType });
        baseInspection = await inspectDocumentWithWorker({
          documentId: doc1Id,
          fileType: "pptx",
          file: blob,
          fileName: "synthetic_stem_demo.pptx",
        });
        inspectionMode = "live_worker";
      } catch {
        baseInspection = buildFallbackSamplePptxInspection(doc1Id);
      }
    } else {
      baseInspection = buildFallbackSamplePptxInspection(doc1Id);
    }

    // The RSA lesson: published in the study room, partly checked in the class
    const rsaPath = locateSample(RSA_SAMPLE.pptx);
    const rsaBuffer = rsaPath ? fs.readFileSync(rsaPath) : undefined;
    let rsaInspection: InspectionResult | null = null;
    if (rsaBuffer && inspectionMode === "live_worker") {
      try {
        rsaInspection = await inspectDocumentWithWorker({
          documentId: doc3Id,
          fileType: "pptx",
          file: new Blob([rsaBuffer], { type: contentType }),
          fileName: RSA_SAMPLE.pptx,
        });
      } catch {
        rsaInspection = null; // the study room falls back to the STEM sample
      }
    }

    // The smart city lesson: easy reading with no equations, open to the whole class
    const cityPath = locateSample(SMART_CITY_SAMPLE.pptx);
    const cityBuffer = cityPath ? fs.readFileSync(cityPath) : undefined;
    let cityInspection: InspectionResult | null = null;
    if (cityBuffer && inspectionMode === "live_worker") {
      try {
        cityInspection = await inspectDocumentWithWorker({
          documentId: doc5Id,
          fileType: "pptx",
          file: new Blob([cityBuffer], { type: contentType }),
          fileName: SMART_CITY_SAMPLE.pptx,
        });
      } catch {
        cityInspection = null; // the course is left out until the worker is back
      }
    }

    const calcCourseTemplate: CourseCardItem = {
      id: calcCourseId,
      courseCode: "MA1201",
      shortCode: "MA12",
      courseName: "Calculus II: Definite Integrals & Polar Coordinates",
      department: "Mathematics",
      coordinator: userFullName,
      assistantCount: 2,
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

    const crypCourseTemplate: CourseCardItem = {
      id: crypCourseId,
      courseCode: "IF3120",
      shortCode: "IF31",
      courseName: "Cryptography & Network Security",
      department: "Informatics",
      coordinator: "Rayka Dharma",
      assistantCount: 1,
      workspaceMode: "private_accommodation",
      inviteCode: "CRYP26",
      deckCount: 0,
      slideCount: 0,
      equationCount: 0,
      readinessScore: 0,
      status: "verified",
      previewKind: "crypto",
      previewLatex: String.raw`c \equiv m^e \pmod{n}, \quad m \equiv c^d \pmod{n}`,
      featuredDocId: "",
    };

    const cityCourseTemplate: CourseCardItem = {
      id: cityCourseId,
      courseCode: "SC1001",
      shortCode: "SC10",
      courseName: "Introduction to Smart Cities",
      department: "Urban Technology",
      coordinator: userFullName,
      assistantCount: 1,
      workspaceMode: "classroom_official",
      inviteCode: "CITY26",
      deckCount: 0,
      slideCount: 0,
      equationCount: 0,
      readinessScore: 0,
      status: "verified",
      previewKind: "smartcity",
      featuredDocId: "",
    };

    const items1 = calibrateWeek1Items(
      buildMappedItemsForDoc(doc1Id, baseInspection)
    );
    const doc1Record = await buildDocumentFromWorkerInspection({
      courseId: calcCourseId,
      documentId: doc1Id,
      title: "Definite Integrals, Polar Curves & Alt Text",
      fileName: "week1_definite_integrals_demo.pptx",
      fileType: "pptx",
      uploaderName: userFullName,
      workspaceMode: "classroom_official",
      inspection: baseInspection,
      items: items1,
    });
    doc1Record.weekLabel = "Week 1";

    const items2 = preparePublishedItems(
      buildMappedItemsForDoc(doc2Id, baseInspection),
      "Evan Christian Nainggolan (TA)"
    );
    const doc2Record = await buildDocumentFromWorkerInspection({
      courseId: calcCourseId,
      documentId: doc2Id,
      title: "Taylor Series & Numerical Error Bounds",
      fileName: "week2_taylor_numerical_demo.pptx",
      fileType: "pptx",
      uploaderName: "Evan Christian Nainggolan",
      workspaceMode: "classroom_official",
      inspection: baseInspection,
      items: items2,
    });
    doc2Record.weekLabel = "Week 2";
    doc2Record.status = "published";
    doc2Record.readinessScore = 100;

    const items3 = rsaInspection
      ? reviewRsaSampleItems(buildMappedItemsForDoc(doc3Id, rsaInspection), {
          reviewerName: "Rayhan Agnan Kusuma",
          leaveSomeToCheck: false,
        })
      : preparePublishedItems(
          buildMappedItemsForDoc(doc3Id, baseInspection),
          "Rayhan Agnan Kusuma"
        );
    const inspection3 = rsaInspection ?? baseInspection;
    const fileBuffer3 = rsaInspection ? rsaBuffer : fileBuffer;
    const doc3Record = await buildDocumentFromWorkerInspection({
      courseId: crypCourseId,
      documentId: doc3Id,
      title: rsaInspection
        ? RSA_SAMPLE.title
        : "RSA Modular Arithmetic & Normal Proofs",
      fileName: "if3120_rsa_private_accommodation.pptx",
      fileType: "pptx",
      uploaderName: "Rayhan Agnan Kusuma",
      workspaceMode: "private_accommodation",
      inspection: inspection3,
      items: items3,
    });
    doc3Record.weekLabel = "Week 1";
    doc3Record.status = "published";
    doc3Record.readinessScore = 100;

    const items4 = rsaInspection
      ? reviewRsaSampleItems(buildMappedItemsForDoc(doc4Id, rsaInspection), {
          reviewerName: "Evan Christian Nainggolan (TA)",
          leaveSomeToCheck: true,
        })
      : [];
    const doc4Record = rsaInspection
      ? await buildDocumentFromWorkerInspection({
          courseId: calcCourseId,
          documentId: doc4Id,
          title: RSA_SAMPLE.title,
          fileName: RSA_SAMPLE.pptx,
          fileType: "pptx",
          uploaderName: "Evan Christian Nainggolan",
          workspaceMode: "classroom_official",
          inspection: rsaInspection,
          items: items4,
        })
      : null;
    if (doc4Record) doc4Record.weekLabel = "Week 3";

    const items5 = cityInspection
      ? reviewSmartCityItems(
          buildMappedItemsForDoc(doc5Id, cityInspection),
          "Evan Christian Nainggolan (TA)"
        )
      : [];
    const doc5Record = cityInspection
      ? await buildDocumentFromWorkerInspection({
          courseId: cityCourseId,
          documentId: doc5Id,
          title: SMART_CITY_SAMPLE.title,
          fileName: SMART_CITY_SAMPLE.pptx,
          fileType: "pptx",
          uploaderName: "Evan Christian Nainggolan",
          workspaceMode: "classroom_official",
          inspection: cityInspection,
          items: items5,
        })
      : null;
    if (doc5Record) {
      doc5Record.weekLabel = "Week 1";
      doc5Record.status = "published";
      doc5Record.readinessScore = 100;
    }

    if (supabaseConfigured && userId) {
      const supaResult = await seedFullDemoWorkspaceInSupabase({
        userId,
        userEmail,
        userFullName,
        demoAccounts: DEMO_ACCOUNTS.map((a) => ({
          id: a.id,
          email: a.email,
          fullName: a.fullName,
          role: a.role,
        })),
        calcCourse: calcCourseTemplate,
        crypCourse: crypCourseTemplate,
        cityCourse: doc5Record ? cityCourseTemplate : undefined,
        docs: [
          {
            courseId: calcCourseId,
            document: doc1Record,
            slides: baseInspection.slides,
            items: items1,
            publish: false,
          },
          {
            courseId: calcCourseId,
            document: doc2Record,
            slides: baseInspection.slides,
            items: items2,
            publish: true,
          },
          {
            courseId: crypCourseId,
            document: doc3Record,
            slides: inspection3.slides,
            items: items3,
            publish: true,
            fileBuffer: fileBuffer3,
          },
          ...(doc4Record && rsaInspection
            ? [
                {
                  courseId: calcCourseId,
                  document: doc4Record,
                  slides: rsaInspection.slides,
                  items: items4,
                  publish: false,
                  fileBuffer: rsaBuffer,
                },
              ]
            : []),
          ...(doc5Record && cityInspection
            ? [
                {
                  courseId: cityCourseId,
                  document: doc5Record,
                  slides: cityInspection.slides,
                  items: items5,
                  publish: true,
                  fileBuffer: cityBuffer,
                },
              ]
            : []),
        ],
        fileBuffer,
        contentType,
      });

      return NextResponse.json(
        {
          ok: true,
          mode: supaResult.alreadySeeded ? "already_seeded" : inspectionMode,
          state: supaResult.state,
        },
        { status: 200 }
      );
    }

    // Offline JSON fallback path
    if (!existingCalc) {
      await applyServerWorkspaceMutation(
        { type: "add_or_join_course", course: calcCourseTemplate },
        userId
      );
    }
    if (!existingCryp) {
      await applyServerWorkspaceMutation(
        { type: "add_or_join_course", course: crypCourseTemplate },
        userId
      );
    }
    if (!existingCity && doc5Record) {
      await applyServerWorkspaceMutation(
        { type: "add_or_join_course", course: cityCourseTemplate },
        userId
      );
    }

    for (const account of DEMO_ACCOUNTS) {
      const memberEmail = account.email.toLowerCase();
      if (memberEmail === userEmail) continue;

      const calcMember: CourseMemberItem = {
        id: account.id,
        courseId: calcCourseId,
        fullName: account.fullName,
        email: account.email,
        initials: deriveInitials(account.fullName),
        role: account.role,
        permissionSummary: getRolePermissionSummary(account.role),
        contributionStat:
          account.role === "assistant"
            ? "Verified 9 equations & alt text"
            : account.role === "volunteer"
              ? "Maintains private study access"
              : account.role === "student"
                ? "Active screen-reader member"
                : "Course owner & publisher",
        joinedAt: "Demo roster",
      };
      await applyServerWorkspaceMutation(
        { type: "add_member", courseId: calcCourseId, member: calcMember },
        userId
      );
      if (doc5Record) {
        await applyServerWorkspaceMutation(
          {
            type: "add_member",
            courseId: cityCourseId,
            member: { ...calcMember, courseId: cityCourseId },
          },
          userId
        );
      }

      if (account.role === "volunteer" || account.role === "student") {
        await applyServerWorkspaceMutation(
          {
            type: "add_member",
            courseId: crypCourseId,
            member: {
              ...calcMember,
              courseId: crypCourseId,
            },
          },
          userId
        );
      }
    }

    const calcHasDocs = existing.customDocuments.some(
      (d) => d.courseId === calcCourseId
    );
    const crypHasDocs = existing.customDocuments.some(
      (d) => d.courseId === crypCourseId
    );

    if (!calcHasDocs) {
      await saveInspectedDocumentToServerDb({
        courseId: calcCourseId,
        document: doc1Record,
        slides: baseInspection.slides,
        items: items1,
        userId,
        fileBuffer,
        contentType,
      });

      const openFlagTarget =
        items1.find((i) => i.status === "flagged_by_student") ?? items1[0];
      if (openFlagTarget) {
        await applyServerWorkspaceMutation(
          {
            type: "submit_student_flag",
            courseId: calcCourseId,
            docId: doc1Record.id,
            itemId: openFlagTarget.id,
            category: "math_readout_issue",
            categoryLabel: "Math Readout",
            note: "Screen reader pauses briefly between the integral bounds and squared term; please verify MathML grouping.",
            reportedBy: "Rayka Dharma Pranandita",
          },
          userId
        );
      }

      await saveInspectedDocumentToServerDb({
        courseId: calcCourseId,
        document: doc2Record,
        slides: baseInspection.slides,
        items: items2,
        userId,
        fileBuffer,
        contentType,
      });

      await applyServerWorkspaceMutation(
        {
          type: "publish_document",
          courseId: calcCourseId,
          docId: doc2Record.id,
        },
        userId
      );

      const resolvedTarget =
        items2.find((i) => !isFormulaIssue(i.issueType) && !i.isDecorative) ??
        items2[0];
      if (resolvedTarget) {
        const afterSubmit = await applyServerWorkspaceMutation(
          {
            type: "submit_student_flag",
            courseId: calcCourseId,
            docId: doc2Record.id,
            itemId: resolvedTarget.id,
            category: "unclear_alt",
            categoryLabel: "Alt Text Clarity",
            note: "Could the description explicitly state the labeled coordinate values along the axes?",
            reportedBy: "Rayka Dharma Pranandita",
          },
          userId
        );

        const courseFlags = afterSubmit.state.flagsByCourseId[calcCourseId] ?? [];
        const createdFlag: CourseFlagItem | undefined = courseFlags.find(
          (f) => f.issueId === resolvedTarget.id && f.status === "open"
        );
        if (createdFlag) {
          await applyServerWorkspaceMutation(
            {
              type: "toggle_course_flag",
              courseId: calcCourseId,
              flagId: createdFlag.id,
              resolvedBy: "Evan Christian Nainggolan (TA)",
            },
            userId
          );
        }
      }
    }

    if (!calcHasDocs && doc4Record && rsaInspection) {
      await saveInspectedDocumentToServerDb({
        courseId: calcCourseId,
        document: doc4Record,
        slides: rsaInspection.slides,
        items: items4,
        userId,
        fileBuffer: rsaBuffer,
        contentType,
      });
    }

    if (!crypHasDocs) {
      await saveInspectedDocumentToServerDb({
        courseId: crypCourseId,
        document: doc3Record,
        slides: inspection3.slides,
        items: items3,
        userId,
        fileBuffer: fileBuffer3,
        contentType,
      });

      await applyServerWorkspaceMutation(
        {
          type: "publish_document",
          courseId: crypCourseId,
          docId: doc3Record.id,
        },
        userId
      );
    }

    const cityHasDocs = existing.customDocuments.some(
      (d) => d.courseId === cityCourseId
    );
    if (!cityHasDocs && doc5Record && cityInspection) {
      await saveInspectedDocumentToServerDb({
        courseId: cityCourseId,
        document: doc5Record,
        slides: cityInspection.slides,
        items: items5,
        userId,
        fileBuffer: cityBuffer,
        contentType,
      });
      await applyServerWorkspaceMutation(
        {
          type: "publish_document",
          courseId: cityCourseId,
          docId: doc5Record.id,
        },
        userId
      );
    }

    const finalState = await getServerWorkspaceSnapshot(userId);
    return NextResponse.json(
      {
        ok: true,
        mode: inspectionMode,
        state: finalState,
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load demo workspace";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
