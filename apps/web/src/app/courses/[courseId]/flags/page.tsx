import type { Metadata } from "next";
import { CourseFlagsClient } from "@/components/courses/CourseFlagsClient";
import {
  getServerCourseById,
  getServerDocumentsByCourseId,
  getServerFlagsByCourseId,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface CourseFlagsPageProps {
  params: Promise<{ courseId: string }>;
}

export async function generateMetadata({
  params,
}: CourseFlagsPageProps): Promise<Metadata> {
  const { courseId } = await params;
  const course = await getServerCourseById(courseId);

  return {
    title: `Student Flags — ${course.courseCode} | Equadoc`,
    description: `Student-reported accessibility revision queue for ${course.courseName} (${course.courseCode}).`,
  };
}

export default async function CourseFlagsPage({
  params,
}: CourseFlagsPageProps) {
  const { courseId } = await params;
  const course = await getServerCourseById(courseId);
  const [documents, flags] = await Promise.all([
    getServerDocumentsByCourseId(course.id),
    getServerFlagsByCourseId(course.id),
  ]);

  return (
    <CourseFlagsClient
      course={course}
      documents={documents}
      initialFlags={flags}
    />
  );
}
