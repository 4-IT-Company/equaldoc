import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessibleReaderClient } from "@/components/courses/AccessibleReaderClient";
import {
  findServerCourseOrNull,
  findServerDocumentOrNull,
  getServerInspectionItems,
  getServerSlidesByDocId,
} from "@/lib/server-db";
import { isSupabaseServerConfigured } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface AccessibleReaderPageProps {
  params: Promise<{ courseId: string; docId: string }>;
}

export async function generateMetadata({
  params,
}: AccessibleReaderPageProps): Promise<Metadata> {
  const { courseId, docId } = await params;
  const [course, document] = await Promise.all([
    findServerCourseOrNull(courseId),
    findServerDocumentOrNull(courseId, docId),
  ]);
  if (!course || !document) {
    return { title: "Accessible Reader Not Found | Equadoc" };
  }

  return {
    title: `Reader: ${document.title} — ${course.courseCode} | Equadoc`,
    description: `Accessible HTML5 and native W3C MathML lecture reader for ${document.title} (${course.courseCode}).`,
  };
}

export default async function AccessibleReaderPage({
  params,
}: AccessibleReaderPageProps) {
  const { courseId, docId } = await params;

  let isAuthenticatedSession = false;
  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticatedSession = Boolean(user);
  }

  const [course, document] = await Promise.all([
    findServerCourseOrNull(courseId),
    findServerDocumentOrNull(courseId, docId),
  ]);
  if (!course || !document) notFound();
  const [rawItems, slides] = await Promise.all([
    getServerInspectionItems(document.id),
    getServerSlidesByDocId(document.id),
  ]);
  const sortedItems = [...rawItems].sort(
    (a, b) => a.slideNumber - b.slideNumber
  );

  return (
    <AccessibleReaderClient
      course={course}
      document={document}
      initialItems={sortedItems}
      initialSlides={slides}
      isAuthenticatedSession={isAuthenticatedSession}
    />
  );
}
