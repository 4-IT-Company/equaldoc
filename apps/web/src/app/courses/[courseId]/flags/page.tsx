import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseFlagsClient } from "@/components/courses/CourseFlagsClient";
import {
  findServerCourseOrNull,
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
  const course = await findServerCourseOrNull(courseId);
  if (!course) {
    return { title: "Workspace Not Found | Equadoc" };
  }

  return {
    title: `Student Flags — ${course.courseCode} | Equadoc`,
    description: `Student-reported accessibility revision queue for ${course.courseName} (${course.courseCode}).`,
  };
}

export default async function CourseFlagsPage({
  params,
}: CourseFlagsPageProps) {
  const { courseId } = await params;
  const course = await findServerCourseOrNull(courseId);
  if (!course) notFound();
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
