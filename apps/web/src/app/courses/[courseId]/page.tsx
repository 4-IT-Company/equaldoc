import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseDetailClient } from "@/components/courses/CourseDetailClient";
import {
  findServerCourseOrNull,
  getServerDocumentsByCourseId,
  getServerFlagsByCourseId,
  getServerMembersByCourseId,
} from "@/lib/server-db";
import { getServerInitialSession } from "@/lib/supabase/server-session";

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
    return { title: "Workspace Not Found | EqualDoc" };
  }

  return {
    title: `${course.courseCode}: ${course.courseName} | EqualDoc`,
    description: `Manage lecture decks, WCAG 2.2 AA readiness, and accessibility remediation for ${course.courseCode}.`,
  };
}

export default async function CourseDetailPage({
  params,
}: CourseDetailPageProps) {
  const { courseId } = await params;
  const [course, initialSession] = await Promise.all([
    findServerCourseOrNull(courseId),
    getServerInitialSession(),
  ]);
  if (!course) notFound();
  const [documents, members, flags] = await Promise.all([
    getServerDocumentsByCourseId(course.id),
    getServerMembersByCourseId(course.id),
    getServerFlagsByCourseId(course.id),
  ]);

  return (
    <CourseDetailClient
      course={course}
      documents={documents}
      initialMembers={members}
      initialFlags={flags}
      initialSession={initialSession}
    />
  );
}
