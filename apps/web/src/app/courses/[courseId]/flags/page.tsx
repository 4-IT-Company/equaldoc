import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseFlagsClient } from "@/components/courses/CourseFlagsClient";
import {
  findServerCourseOrNull,
  getServerDocumentsByCourseId,
  getServerFlagsByCourseId,
  getServerMembersByCourseId,
} from "@/lib/server-db";
import { getServerInitialSession } from "@/lib/supabase/server-session";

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
    return { title: "Workspace Not Found | EqualDoc" };
  }

  return {
    title: `Student Flags — ${course.courseCode} | EqualDoc`,
    description: `Student-reported accessibility revision queue for ${course.courseName} (${course.courseCode}).`,
  };
}

export default async function CourseFlagsPage({
  params,
}: CourseFlagsPageProps) {
  const { courseId } = await params;
  const [course, initialSession] = await Promise.all([
    findServerCourseOrNull(courseId),
    getServerInitialSession(),
  ]);
  if (!course) notFound();
  const [documents, flags, members] = await Promise.all([
    getServerDocumentsByCourseId(course.id),
    getServerFlagsByCourseId(course.id),
    getServerMembersByCourseId(course.id),
  ]);

  return (
    <CourseFlagsClient
      course={course}
      documents={documents}
      initialFlags={flags}
      initialMembers={members}
      initialSession={initialSession}
    />
  );
}
