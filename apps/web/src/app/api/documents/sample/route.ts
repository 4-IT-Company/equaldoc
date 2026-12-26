import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { RSA_SAMPLE } from "@/lib/rsa-sample-review";

/**
 * GET /api/documents/sample?type=pptx|pdf
 * Streams our own sample lesson (evidence/sample-deck), so one-click samples
 * go through the same worker as any upload.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeParam = (searchParams.get("type") || "pptx").toLowerCase();
  const isPdf = typeParam === "pdf";

  const fileName = isPdf ? RSA_SAMPLE.pdf : RSA_SAMPLE.pptx;
  const contentType = isPdf
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.presentationml.presentation";

  const candidates = [
    path.resolve(process.cwd(), "samples", fileName),
    path.resolve(process.cwd(), "apps", "web", "samples", fileName),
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
