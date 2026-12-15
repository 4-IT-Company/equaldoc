import type { ReactNode } from "react";
import { WorkspaceLayoutShell } from "@/components/courses/WorkspaceLayoutShell";
import { getServerInitialSession } from "@/lib/supabase/server-session";

export default async function CoursesLayout({
  children,
}: {
  children: ReactNode;
}) {
  const initialSession = await getServerInitialSession();
  return (
    <WorkspaceLayoutShell initialAuthenticated={Boolean(initialSession)}>
      {children}
    </WorkspaceLayoutShell>
  );
}
