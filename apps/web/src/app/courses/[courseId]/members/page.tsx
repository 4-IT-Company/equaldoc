import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseMembersClient } from "@/components/courses/CourseMembersClient";
import {
  findServerCourseOrNull,
  getServerDocumentsByCourseId,
  getServerFlagsByCourseId,
  getServerMembersByCourseId,
} from "@/lib/server-db";
import { getServerInitialSession } from "@/lib/supabase/server-session";

export const dynamic = "force-dynamic";

interface CourseMembersPageProps {
  params: Promise<{ courseId: string }>;
}

export async function generateMetadata({
  params,
}: CourseMembersPageProps): Promise<Metadata> {
  const { courseId } = await params;
  const course = await findServerCourseOrNull(courseId);
  if (!course) {
    return { title: "Workspace Not Found | EqualDoc" };
  }

  return {
    title: `Members & Access — ${course.courseCode} | EqualDoc`,
    description: `Functional classroom roles, invite code management, and privacy governance for ${course.courseName} (${course.courseCode}).`,
  };
}

export default async function CourseMembersPage({
  params,
}: CourseMembersPageProps) {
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
  const openFlagCount = flags.filter((flag) => flag.status === "open").length;

  return (
    <CourseMembersClient
      course={course}
      documents={documents}
      initialMembers={members}
      initialFlags={flags}
      openFlagCount={openFlagCount}
      initialSession={initialSession}
    />
  );
}
