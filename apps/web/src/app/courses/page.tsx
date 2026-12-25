import type { Metadata } from "next";
import { CoursesDashboardClient } from "@/components/courses/CoursesDashboardClient";
import { buildWeeklySchedule } from "@/lib/mock-data";
import { getServerWorkspaceSnapshot } from "@/lib/server-db";
import { getServerInitialSession } from "@/lib/supabase/server-session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Courses | EqualDoc",
  description:
    "Manage STEM classroom workspaces, track accessibility remediation progress, and launch side-by-side verification.",
};

export default async function CoursesPage() {
  const initialSession = await getServerInitialSession();
  const initialWorkspace = await getServerWorkspaceSnapshot(
    initialSession?.user.id
  );
  const weekly = buildWeeklySchedule(new Date());

  return (
    <CoursesDashboardClient
      initialSession={initialSession}
      initialWorkspace={initialWorkspace}
      initialSchedule={weekly.days}
      initialScheduleMonth={weekly.monthLabel}
    />
  );
}
