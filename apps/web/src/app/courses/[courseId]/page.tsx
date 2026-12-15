import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseDetailClient } from "@/components/courses/CourseDetailClient";
import {
  findServerCourseOrNull,
  getServerDocumentsByCourseId,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface CourseDetailPageProps {
  params: Promise<{ courseId: string }>;
}

export async function generateMetadata({
  params,
}: CourseDetailPageProps): Promise<Metadata> {
  const { courseId } = await params;
  const course = await findServerCourseOrNull(courseId);
  if (!course) {
    return { title: "Workspace Not Found | Equadoc" };
  }

  return {
    title: `${course.courseCode}: ${course.courseName} | Equadoc`,
    description: `Manage lecture decks, WCAG 2.2 AA readiness, and accessibility remediation for ${course.courseCode}.`,
  };
}

export default async function CourseDetailPage({
  params,
}: CourseDetailPageProps) {
  const { courseId } = await params;
  const course = await findServerCourseOrNull(courseId);
  if (!course) notFound();
  const documents = await getServerDocumentsByCourseId(course.id);

  return <CourseDetailClient course={course} documents={documents} />;
}
