import type { ReactNode } from "react";
import { WorkspaceLayoutShell } from "@/components/courses/WorkspaceLayoutShell";

export default function CoursesLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <WorkspaceLayoutShell>{children}</WorkspaceLayoutShell>;
}
