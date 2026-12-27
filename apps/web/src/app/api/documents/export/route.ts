import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createElement } from "react";
import { ReaderFigureSvg } from "@/components/courses/ReaderFigureSvg";
import { loadBundleFontCss } from "@/lib/bundle-fonts";
import { embedPictures } from "@/lib/embed-pictures";
import { buildAccessibleHtmlBundle } from "@/lib/html-bundle";
import { canReviewAndEdit } from "@/lib/rbac";
import {
  findServerCourseOrNull,
  findServerDocumentOrNull,
  getServerInspectionItems,
  getServerSlidesByDocId,
  resolveRequestFallbackRole,
} from "@/lib/server-db";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getSupabaseCourseBundle,
  getSupabaseDocumentBundle,
  resolveSupabaseCourseActor,
} from "@/lib/supabase/workspace-repo";

export const maxDuration = 60;

function sanitizeFileSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "equadoc-accessible-lecture";
}

/**
 * GET /api/documents/export?courseId=...&docId=...
 * Streams a standalone, NVDA + MathCAT compatible WCAG 2.2 AA HTML5 + MathML
 * bundle download for a published deck (or Public Showcase sample lesson).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const courseId = String(searchParams.get("courseId") || "").trim();
  const docId = String(searchParams.get("docId") || "").trim();

  if (!courseId || !docId) {
    return NextResponse.json(
      { error: "Both 'courseId' and 'docId' query parameters are required." },
      { status: 400 }
    );
  }

  const isPublicShowcase =
    courseId === "calc-2" && docId === "bab-4-integral";

  if (!isPublicShowcase && isSupabaseServerConfigured()) {
    const supabase: SupabaseClient = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const [bundle, courseBundle, actor] = await Promise.all([
      getSupabaseDocumentBundle(courseId, docId, supabase),
      getSupabaseCourseBundle(courseId, supabase),
      resolveSupabaseCourseActor(user.id, courseId, supabase),
    ]);

    if (!bundle) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    if (!actor || !actor.isMember) {
      return NextResponse.json(
        { error: "You are not a member of this workspace." },
        { status: 403 }
      );
    }

    if (
      !canReviewAndEdit(actor.role) &&
      bundle.document.status !== "published"
    ) {
      return NextResponse.json(
        {
          error:
            "Accessible HTML5 downloads open for students once teaching staff publish the verified edition.",
        },
        { status: 403 }
      );
    }

    const courseCode = courseBundle?.course.courseCode || "COURSE";
    const html = buildAccessibleHtmlBundle({
      courseCode,
      docTitle: bundle.document.title,
      publishedVersion: bundle.document.publishedVersion ?? 1,
      slides: bundle.slides,
      items: await embedPictures(bundle.items),
      fontCss: await loadBundleFontCss(),
    });
    const fileSlug = sanitizeFileSlug(
      `${courseCode}-${bundle.document.title}`
    );
    const version = bundle.document.publishedVersion ?? 1;

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileSlug}-accessible-v${version}.html"`,
        "X-Robots-Tag": "noindex, nofollow",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  const [course, doc] = await Promise.all([
    findServerCourseOrNull(courseId),
    findServerDocumentOrNull(courseId, docId),
  ]);

  if (!course || !doc) {
    return NextResponse.json(
      { error: "Document not found." },
      { status: 404 }
    );
  }

  if (!isPublicShowcase) {
    const fallbackRole = resolveRequestFallbackRole(request);
    if (!canReviewAndEdit(fallbackRole) && doc.status !== "published") {
      return NextResponse.json(
        {
          error:
            "Accessible HTML5 downloads open for students once teaching staff publish the verified edition.",
        },
        { status: 403 }
      );
    }
  }

  const [slides, items] = await Promise.all([
    getServerSlidesByDocId(doc.id),
    getServerInspectionItems(doc.id),
  ]);

  // Next.js does not allow a static import of react-dom/server here.
  const { renderToStaticMarkup } = await import("react-dom/server");
  const drawings = isPublicShowcase
    ? Object.fromEntries(
        items
          .filter((item) => item.issueType === "missing_alt")
          .map((item) => [
            item.id,
            renderToStaticMarkup(
              createElement(ReaderFigureSvg, {
                courseId: course.id,
                itemId: item.id,
                label: `Figure on slide ${item.slideNumber}`,
              })
            ),
          ])
      )
    : undefined;

  const html = buildAccessibleHtmlBundle({
    courseCode: course.courseCode,
    docTitle: doc.title,
    publishedVersion: doc.publishedVersion ?? 1,
    slides,
    items: await embedPictures(items),
    drawings,
    fontCss: await loadBundleFontCss(),
  });
  const fileSlug = sanitizeFileSlug(`${course.courseCode}-${doc.title}`);
  const version = doc.publishedVersion ?? 1;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileSlug}-accessible-v${version}.html"`,
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
