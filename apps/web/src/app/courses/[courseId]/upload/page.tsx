import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseDetailClient } from "@/components/courses/CourseDetailClient";
import {
  findServerCourseOrNull,
  getServerDocumentsByCourseId,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface CourseUploadPageProps {
  params: Promise<{ courseId: string }>;
}

export async function generateMetadata({
  params,
}: CourseUploadPageProps): Promise<Metadata> {
  const { courseId } = await params;
  const course = await findServerCourseOrNull(courseId);
  if (!course) {
    return { title: "Workspace Not Found | Equadoc" };
  }

  return {
    title: `Upload Lecture Deck — ${course.courseCode} | Equadoc`,
    description: `Upload .pptx or .pdf lecture slides for deterministic OpenXML and PyMuPDF inspection in ${course.courseCode}.`,
  };
}

export default async function CourseUploadPage({
  params,
}: CourseUploadPageProps) {
  const { courseId } = await params;
  const course = await findServerCourseOrNull(courseId);
  if (!course) notFound();
  const documents = await getServerDocumentsByCourseId(course.id);

  return (
    <CourseDetailClient
      course={course}
      documents={documents}
      initialUploadOpen={true}
    />
  );
}
