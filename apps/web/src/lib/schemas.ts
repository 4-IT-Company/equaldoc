import { z } from "zod";

export const MathValidateRequestSchema = z.object({
  latex: z.string().min(1, "LaTeX input cannot be empty").max(4000),
  displayMode: z.boolean().optional().default(true),
  annotate: z.boolean().optional().default(true),
});

export type MathValidateRequest = z.infer<typeof MathValidateRequestSchema>;

export const DocumentInspectRequestSchema = z.object({
  documentId: z.string().min(1),
  fileType: z.enum(["pptx", "pdf"]),
  storagePath: z.string().min(1),
  sourceRightsAttestation: z.enum([
    "author_authorized",
    "private_accommodation",
    "synthetic_open",
  ]),
});

export type DocumentInspectRequest = z.infer<
  typeof DocumentInspectRequestSchema
>;

export const PublishDocumentRequestSchema = z.object({
  documentId: z.string().min(1),
  issues: z
    .array(
      z.object({
        id: z.string().min(1),
        issue_type: z.enum([
          "missing_alt",
          "formula_omml",
          "formula_bitmap",
          "missing_title",
          "image_only_slide",
          "chart_image",
        ]),
        status: z.enum(["pending_review", "verified", "flagged_by_student"]),
        temml_compile_passed: z.boolean().optional(),
      })
    )
    .optional()
    .default([]),
});

export type PublishDocumentRequest = z.infer<
  typeof PublishDocumentRequestSchema
>;

export const ReaderReportRequestSchema = z.object({
  outputId: z.string().min(1),
  issueId: z.string().min(1),
  category: z.enum(["unclear_alt", "math_readout_issue", "broken_order"]),
  note: z.string().min(3, "Please provide a brief description").max(500),
});

export type ReaderReportRequest = z.infer<typeof ReaderReportRequestSchema>;
