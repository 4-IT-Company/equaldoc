import type { Metadata } from "next";
import { DocumentOverviewClient } from "@/components/courses/DocumentOverviewClient";
import {
  getServerCourseById,
  getServerDocumentById,
  getServerInspectionItems,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface DocumentOverviewPageProps {
  params: Promise<{ courseId: string; docId: string }>;
}

export async function generateMetadata({
  params,
}: DocumentOverviewPageProps): Promise<Metadata> {
  const { courseId, docId } = await params;
  const [course, document] = await Promise.all([
    getServerCourseById(courseId),
    getServerDocumentById(courseId, docId),
  ]);

  return {
    title: `${document.title} — ${course.courseCode} | Equadoc`,
    description: `Accessibility inspection overview, MathML verification gate, and slide audit queue for ${document.fileName}.`,
  };
}

export default async function DocumentOverviewPage({
  params,
}: DocumentOverviewPageProps) {
  const { courseId, docId } = await params;
  const [course, document] = await Promise.all([
    getServerCourseById(courseId),
    getServerDocumentById(courseId, docId),
  ]);
  const items = await getServerInspectionItems(document.id);

  return (
    <DocumentOverviewClient
      course={course}
      document={document}
      initialItems={items}
    />
  );
}
