import type { Metadata } from "next";
import { AccessibleReaderClient } from "@/components/courses/AccessibleReaderClient";
import {
  getServerCourseById,
  getServerDocumentById,
  getServerInspectionItems,
  getServerSlidesByDocId,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface AccessibleReaderPageProps {
  params: Promise<{ courseId: string; docId: string }>;
}

export async function generateMetadata({
  params,
}: AccessibleReaderPageProps): Promise<Metadata> {
  const { courseId, docId } = await params;
  const course = getServerCourseById(courseId);
  const document = getServerDocumentById(courseId, docId);

  return {
    title: `Reader: ${document.title} — ${course.courseCode} | Equadoc`,
    description: `Accessible HTML5 and native W3C MathML lecture reader for ${document.title} (${course.courseCode}).`,
  };
}

export default async function AccessibleReaderPage({
  params,
}: AccessibleReaderPageProps) {
  const { courseId, docId } = await params;
  const course = getServerCourseById(courseId);
  const document = getServerDocumentById(courseId, docId);
  const sortedItems = [...getServerInspectionItems(document.id)].sort(
    (a, b) => a.slideNumber - b.slideNumber
  );
  const slides = getServerSlidesByDocId(document.id);

  return (
    <AccessibleReaderClient
      course={course}
      document={document}
      initialItems={sortedItems}
      initialSlides={slides}
    />
  );
}
