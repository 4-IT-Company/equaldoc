import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessibleReaderClient } from "@/components/courses/AccessibleReaderClient";
import {
  findServerCourseOrNull,
  findServerDocumentOrNull,
  getServerFlagsByCourseId,
  getServerInspectionItems,
  getServerMembersByCourseId,
  getServerSlidesByDocId,
} from "@/lib/server-db";
import { getServerInitialSession } from "@/lib/supabase/server-session";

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
    return { title: "Accessible Reader Not Found | EqualDoc" };
  }

  return {
    title: `Reader: ${document.title} — ${course.courseCode} | EqualDoc`,
    description: `Accessible HTML5 and native W3C MathML lecture reader for ${document.title} (${course.courseCode}).`,
  };
}

export default async function AccessibleReaderPage({
  params,
}: AccessibleReaderPageProps) {
  const { courseId, docId } = await params;

  const [initialSession, course, document] = await Promise.all([
    getServerInitialSession(),
    findServerCourseOrNull(courseId),
    findServerDocumentOrNull(courseId, docId),
  ]);
  if (!course || !document) notFound();
  const isAuthenticatedSession = Boolean(initialSession);

  const [rawItems, slides, members, flags] = await Promise.all([
    getServerInspectionItems(document.id),
    getServerSlidesByDocId(document.id),
    isAuthenticatedSession
      ? getServerMembersByCourseId(course.id)
      : Promise.resolve([]),
    isAuthenticatedSession
      ? getServerFlagsByCourseId(course.id)
      : Promise.resolve([]),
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
      initialMembers={members}
      initialFlags={flags}
      initialSession={initialSession}
      isAuthenticatedSession={isAuthenticatedSession}
    />
  );
}
