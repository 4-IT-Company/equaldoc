import type { Metadata } from "next";
import { CourseDetailClient } from "@/components/courses/CourseDetailClient";
import {
  getServerCourseById,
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
  const course = await getServerCourseById(courseId);

  return {
    title: `${course.courseCode}: ${course.courseName} | Equadoc`,
    description: `Manage lecture decks, WCAG 2.2 AA readiness, and accessibility remediation for ${course.courseCode}.`,
  };
}

export default async function CourseDetailPage({
  params,
}: CourseDetailPageProps) {
  const { courseId } = await params;
  const course = await getServerCourseById(courseId);
  const documents = await getServerDocumentsByCourseId(course.id);

  return <CourseDetailClient course={course} documents={documents} />;
}
