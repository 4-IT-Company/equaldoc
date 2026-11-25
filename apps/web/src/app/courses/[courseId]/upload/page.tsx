import type { Metadata } from "next";
import { CourseDetailClient } from "@/components/courses/CourseDetailClient";
import {
  getServerCourseById,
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
  const course = await getServerCourseById(courseId);

  return {
    title: `Upload Lecture Deck — ${course.courseCode} | Equadoc`,
    description: `Upload .pptx or .pdf lecture slides for deterministic OpenXML and PyMuPDF inspection in ${course.courseCode}.`,
  };
}

export default async function CourseUploadPage({
  params,
}: CourseUploadPageProps) {
  const { courseId } = await params;
  const course = await getServerCourseById(courseId);
  const documents = await getServerDocumentsByCourseId(course.id);

  return (
    <CourseDetailClient
      course={course}
      documents={documents}
      initialUploadOpen={true}
    />
  );
}
