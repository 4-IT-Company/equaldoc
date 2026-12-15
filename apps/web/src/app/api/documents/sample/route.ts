import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

/**
 * GET /api/documents/sample?type=pptx|pdf
 * Streams the real copyright-safe synthetic STEM demo binary from
 * equadoc/evidence/pilot-formula/artifacts/ so 1-click sample uploads execute
 * 100% real parsing through the Python FastAPI worker.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeParam = (searchParams.get("type") || "pptx").toLowerCase();
  const isPdf = typeParam === "pdf";

  const fileName = isPdf
    ? "synthetic_stem_demo.pdf"
    : "synthetic_stem_demo.pptx";
  const contentType = isPdf
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.presentationml.presentation";

  // Locate bundled samples (Vercel Root Directory = apps/web) or repo evidence artifacts
  const candidates = [
    path.resolve(process.cwd(), "samples", fileName),
    path.resolve(
      process.cwd(),
      "..",
      "..",
      "evidence",
      "pilot-formula",
      "artifacts",
      fileName
    ),
    path.resolve(
      process.cwd(),
      "evidence",
      "pilot-formula",
      "artifacts",
      fileName
    ),
  ];

  const foundPath = candidates.find((p) => fs.existsSync(p));
  if (!foundPath) {
    return NextResponse.json(
      { error: `Sample artifact '${fileName}' not found on server.` },
      { status: 404 }
    );
  }

  const buffer = fs.readFileSync(foundPath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
