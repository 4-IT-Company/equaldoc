import type { Metadata } from "next";
import { CourseMembersClient } from "@/components/courses/CourseMembersClient";
import {
  getServerCourseById,
  getServerDocumentsByCourseId,
  getServerFlagsByCourseId,
  getServerMembersByCourseId,
} from "@/lib/server-db";

export const dynamic = "force-dynamic";

interface CourseMembersPageProps {
  params: Promise<{ courseId: string }>;
}

export async function generateMetadata({
  params,
}: CourseMembersPageProps): Promise<Metadata> {
  const { courseId } = await params;
  const course = getServerCourseById(courseId);

  return {
    title: `Members & Access — ${course.courseCode} | Equadoc`,
    description: `Functional classroom roles, invite code management, and privacy governance for ${course.courseName} (${course.courseCode}).`,
  };
}

export default async function CourseMembersPage({
  params,
}: CourseMembersPageProps) {
  const { courseId } = await params;
  const course = getServerCourseById(courseId);
  const documents = getServerDocumentsByCourseId(course.id);
  const members = getServerMembersByCourseId(course.id);
  const openFlagCount = getServerFlagsByCourseId(course.id).filter(
    (flag) => flag.status === "open"
  ).length;

  return (
    <CourseMembersClient
      course={course}
      documents={documents}
      initialMembers={members}
      openFlagCount={openFlagCount}
    />
  );
}
