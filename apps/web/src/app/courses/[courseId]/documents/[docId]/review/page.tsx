import type { Metadata } from "next";
import { DocumentReviewClient } from "@/components/courses/DocumentReviewClient";
import {
  getServerCourseById,
  getServerDocumentById,
  getServerInspectionItems,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface DocumentReviewPageProps {
  params: Promise<{ courseId: string; docId: string }>;
  searchParams: Promise<{ item?: string }>;
}

export async function generateMetadata({
  params,
}: DocumentReviewPageProps): Promise<Metadata> {
  const { courseId, docId } = await params;
  const [course, document] = await Promise.all([
    getServerCourseById(courseId),
    getServerDocumentById(courseId, docId),
  ]);

  return {
    title: `Review: ${document.title} — ${course.courseCode} | Equadoc`,
    description: `Side-by-side visual crop and live Temml MathML verification workspace for ${document.fileName}.`,
  };
}

export default async function DocumentReviewPage({
  params,
  searchParams,
}: DocumentReviewPageProps) {
  const { courseId, docId } = await params;
  const { item } = await searchParams;
  const [course, document] = await Promise.all([
    getServerCourseById(courseId),
    getServerDocumentById(courseId, docId),
  ]);
  const items = await getServerInspectionItems(document.id);

  return (
    <DocumentReviewClient
      course={course}
      document={document}
      initialItems={items}
      initialItemId={item}
    />
  );
}
