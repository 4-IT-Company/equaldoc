import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentOverviewClient } from "@/components/courses/DocumentOverviewClient";
import {
  findServerCourseOrNull,
  findServerDocumentOrNull,
  getServerFlagsByCourseId,
  getServerInspectionItems,
  getServerMembersByCourseId,
} from "@/lib/server-db";
import { getServerInitialSession } from "@/lib/supabase/server-session";

export const dynamic = "force-dynamic";

interface DocumentOverviewPageProps {
  params: Promise<{ courseId: string; docId: string }>;
}

export async function generateMetadata({
  params,
}: DocumentOverviewPageProps): Promise<Metadata> {
  const { courseId, docId } = await params;
  const [course, document] = await Promise.all([
    findServerCourseOrNull(courseId),
    findServerDocumentOrNull(courseId, docId),
  ]);
  if (!course || !document) {
    return { title: "Document Not Found | EqualDoc" };
  }

  return {
    title: `${document.title} — ${course.courseCode} | EqualDoc`,
    description: `Accessibility inspection overview, MathML verification gate, and slide audit queue for ${document.fileName}.`,
  };
}

export default async function DocumentOverviewPage({
  params,
}: DocumentOverviewPageProps) {
  const { courseId, docId } = await params;
  const [course, document, initialSession] = await Promise.all([
    findServerCourseOrNull(courseId),
    findServerDocumentOrNull(courseId, docId),
    getServerInitialSession(),
  ]);
  if (!course || !document) notFound();
  const [items, members, flags] = await Promise.all([
    getServerInspectionItems(document.id),
    getServerMembersByCourseId(course.id),
    getServerFlagsByCourseId(course.id),
  ]);

  return (
    <DocumentOverviewClient
      course={course}
      document={document}
      initialItems={items}
      initialMembers={members}
      initialFlags={flags}
      initialSession={initialSession}
    />
  );
}
