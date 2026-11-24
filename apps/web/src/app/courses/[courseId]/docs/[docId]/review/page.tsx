import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

interface DocsReviewAliasPageProps {
  params: Promise<{ courseId: string; docId: string }>;
  searchParams: Promise<{ item?: string }>;
}

/** FLOW.md path compatibility alias: /courses/[courseId]/docs/[docId]/review */
export default async function DocsReviewAliasPage({
  params,
  searchParams,
}: DocsReviewAliasPageProps) {
  const { courseId, docId } = await params;
  const { item } = await searchParams;
  const target = item
    ? `${ROUTES.documentReview(courseId, docId)}?item=${encodeURIComponent(item)}`
    : ROUTES.documentReview(courseId, docId);
  redirect(target);
}
