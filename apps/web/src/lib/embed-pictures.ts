import type { DocumentInspectionItem } from "@/lib/mock-data";
import { isFormulaIssue } from "@/types/database";

// Vercel rejects responses over 4.5 MB, so pictures past this total are left out.
const MAX_TOTAL_CHARS = 3_000_000;

async function toDataUri(src: string, storageOrigin: string | null): Promise<string | null> {
  if (src.startsWith("data:image/")) return src;
  // Only our own storage: this runs on the server, so it must not fetch any other address.
  if (!storageOrigin || !URL.canParse(src) || new URL(src).origin !== storageOrigin) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(10_000), redirect: "error" });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !type.startsWith("image/")) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Puts each picture inside the item, so a downloaded lesson still shows it offline. */
export async function embedPictures(
  items: readonly DocumentInspectionItem[]
): Promise<DocumentInspectionItem[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const storageOrigin = supabaseUrl ? new URL(supabaseUrl).origin : null;
  const pictures = await Promise.all(
    items.map((item) =>
      item.cropImageBase64 && !item.isDecorative && !isFormulaIssue(item.issueType)
        ? toDataUri(item.cropImageBase64, storageOrigin)
        : null
    )
  );
  let total = 0;
  return items.map((item, i) => {
    const picture = pictures[i];
    if (!picture || total + picture.length > MAX_TOTAL_CHARS) {
      return { ...item, cropImageBase64: null };
    }
    total += picture.length;
    return { ...item, cropImageBase64: picture };
  });
}
