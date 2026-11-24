import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

interface DocsReadAliasPageProps {
  params: Promise<{ courseId: string; docId: string }>;
}

/** FLOW.md path compatibility alias: /courses/[courseId]/docs/[docId]/read */
export default async function DocsReadAliasPage({
  params,
}: DocsReadAliasPageProps) {
  const { courseId, docId } = await params;
  redirect(ROUTES.documentRead(courseId, docId));
}
