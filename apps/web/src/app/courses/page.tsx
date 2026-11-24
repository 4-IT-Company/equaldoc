import type { Metadata } from "next";
import { CoursesDashboardClient } from "@/components/courses/CoursesDashboardClient";

export const metadata: Metadata = {
  title: "Courses | Equadoc",
  description:
    "Manage STEM classroom workspaces, track accessibility remediation progress, and launch side-by-side verification.",
};

export default function CoursesPage() {
  return <CoursesDashboardClient />;
}
