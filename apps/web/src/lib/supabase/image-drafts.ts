import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentInspectionItem } from "@/lib/mock-data";
import { mapWorkerIssueToItem } from "@/lib/server-db";
import { buildSemanticTableHtml } from "@/lib/semantic-html";
import { EQUADOC_STORAGE_BUCKET } from "@/lib/supabase/admin";
import { compileLatexToMathML } from "@/lib/temml";
import { draftImagesWithWorker, retryFormulaWithWorker } from "@/lib/worker-client";
import { isFormulaIssue, type IssueType, type WcagRef } from "@/types/database";
import type { IssueDraft } from "@/types/worker";

/** Unique pictures per request: small enough that progress moves and a refusal costs little. */
const PICTURES_PER_REQUEST = 4;
/** Longer than the route may run, so a crashed request frees the deck by itself. */
const LEASE_MS = 150_000;
/** How long another browser waits before asking again while a deck is being drafted. */
const BUSY_RETRY_SECONDS = 10;

type Meta = Record<string, unknown>;

interface DraftRow {
  id: string;
  page_number: number;
  issue_type: IssueType;
  wcag_ref: WcagRef;
  region_meta: Meta | null;
}

export interface ImageDraftProgress {
  total: number;
  done: number;
  failed: number;
  /** Fields the drafts changed, by item id. */
  updates: { id: string; patch: Partial<DocumentInspectionItem> }[];
  /** Wait this long before the next request. */
  retryAfterSeconds: number | null;
  dailyLimitReached: boolean;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function loadDraftRows(
  supabase: SupabaseClient,
  docId: string,
  state?: "pending" | "failed"
): Promise<DraftRow[]> {
  let query = supabase
    .from("issues")
    .select("id, page_number, issue_type, wcag_ref, region_meta")
    .eq("document_id", docId);
  query = state
    ? query.eq("region_meta->>draft_state", state)
    : query.not("region_meta->>draft_state", "is", null);
  const { data, error } = await query.order("page_number").order("id");
  if (error) throw new Error(error.message);
  return (data ?? []) as DraftRow[];
}

async function summarize(
  supabase: SupabaseClient,
  docId: string
): Promise<Pick<ImageDraftProgress, "total" | "done" | "failed">> {
  const rows = await loadDraftRows(supabase, docId);
  const count = (state: string) =>
    rows.filter((r) => r.region_meta?.draft_state === state).length;
  const failed = count("failed");
  return { total: rows.length, done: count("done") + failed, failed };
}

/** Moves a still-pending item on. Returns false when a person settled it in the meantime. */
async function settle(
  supabase: SupabaseClient,
  id: string,
  state: "done" | "failed" | "pending",
  metaPatch: Meta = {},
  columns: Record<string, unknown> = {},
  from: "pending" | "failed" | "done" = "pending"
): Promise<boolean> {
  // Read again right before writing, so a student report or edit made meanwhile is kept
  const { data: fresh } = await supabase
    .from("issues")
    .select("region_meta")
    .eq("id", id)
    .maybeSingle();
  if (!fresh) return false;
  const { data, error } = await supabase
    .from("issues")
    .update({
      ...columns,
      region_meta: {
        ...((fresh.region_meta as Meta | null) ?? {}),
        ...metaPatch,
        draft_state: state,
      },
    })
    .eq("id", id)
    .eq("region_meta->>draft_state", from)
    .select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

async function loadCrop(
  supabase: SupabaseClient,
  row: DraftRow
): Promise<string | null> {
  const path = text(row.region_meta?.crop_storage_path);
  if (!path) return null;
  const { data } = await supabase.storage.from(EQUADOC_STORAGE_BUCKET).download(path);
  if (!data) return null;
  const base64 = Buffer.from(await data.arrayBuffer()).toString("base64");
  return `data:${data.type || "image/png"};base64,${base64}`;
}

/** Equation pictures get one correction round, as at upload. */
async function checkLatex(
  issue: IssueDraft,
  crop: string
): Promise<{ latex: string; valid: boolean }> {
  const latex = text(issue.draft_latex).trim();
  if (!latex) return { latex: "", valid: false };
  const first = compileLatexToMathML(latex, { displayMode: true, annotate: true });
  if (first.valid) return { latex, valid: true };
  try {
    const retry = await retryFormulaWithWorker({
      issue_id: issue.element_id,
      crop_image_base64: crop,
      failed_latex: latex,
      temml_error: first.error ?? "Temml compilation failed",
      context_text: issue.context_text,
    });
    const second = compileLatexToMathML(retry.corrected_latex, {
      displayMode: true,
      annotate: true,
    });
    return { latex: retry.corrected_latex, valid: second.valid };
  } catch {
    return { latex, valid: false };
  }
}

async function applyDraft(
  supabase: SupabaseClient,
  row: DraftRow,
  issue: IssueDraft,
  latex: { latex: string; valid: boolean } | null
): Promise<Partial<DocumentInspectionItem> | null> {
  const meta = row.region_meta ?? {};
  const mapped = mapWorkerIssueToItem({
    documentId: "",
    issue: { ...issue, page_number: row.page_number },
    slidesByIndex: new Map(),
    validatedLatex: latex?.latex,
    temmlCompilePassed: latex?.valid ?? true,
    needsManualEdit: issue.needs_manual_edit || latex?.valid === false,
    retriedViaWorker: false,
  });
  const patch: Partial<DocumentInspectionItem> = {
    draftState: "done",
    issueType: mapped.issueType,
    wcagRef: mapped.wcagRef,
    latexOrText: mapped.latexOrText,
    temmlCompilePassed: mapped.temmlCompilePassed,
    suggestedDecorative: mapped.suggestedDecorative,
    qualityNote: mapped.qualityNote ?? null,
    confidenceScore: mapped.confidenceScore,
    needsManualEdit: mapped.needsManualEdit,
    chartTable: mapped.chartTable ?? null,
    chartTableNote: mapped.chartTableNote ?? null,
    figureKind: mapped.figureKind ?? null,
    longDescription: mapped.longDescription,
    ocrText: mapped.ocrText ?? null,
    ocrTextBlocks: mapped.ocrTextBlocks,
  };

  const claimed = await settle(
    supabase,
    row.id,
    "done",
    {
      suggested_decorative: patch.suggestedDecorative ?? false,
      quality_note: patch.qualityNote ?? meta.quality_note ?? null,
      confidence_score: patch.confidenceScore ?? null,
      needs_manual_edit: patch.needsManualEdit ?? false,
      chart_table: patch.chartTable ?? null,
      chart_table_note: patch.chartTableNote ?? null,
      figure_kind: patch.figureKind ?? null,
      long_description: patch.longDescription ?? null,
      ocr_text: patch.ocrText ?? null,
      ocr_text_blocks: patch.ocrTextBlocks ?? null,
    },
    { issue_type: mapped.issueType, wcag_ref: mapped.wcagRef }
  );
  if (!claimed) return null;

  const isFormula = isFormulaIssue(mapped.issueType);
  const tableHtml = mapped.chartTable
    ? buildSemanticTableHtml(mapped.chartTable)
    : null;
  const { data: written, error } = await supabase
    .from("fixes")
    .update({
      fix_format: tableHtml
        ? "semantic_table_html"
        : isFormula
          ? "mathml_tex"
          : "alt_text",
      draft_latex_or_text: mapped.latexOrText,
      validated_mathml_or_html: isFormula
        ? compileLatexToMathML(mapped.latexOrText, {
            displayMode: true,
            annotate: true,
          }).mathml
        : (tableHtml ?? mapped.latexOrText),
      temml_compile_passed: mapped.temmlCompilePassed,
    })
    .eq("issue_id", row.id)
    // A person who typed a description in the same moment wins
    .eq("draft_latex_or_text", "")
    .select("id");
  if (error) {
    await settle(supabase, row.id, "failed", {}, {}, "done").catch(() => false);
    throw new Error(error.message);
  }
  return written && written.length > 0 ? patch : null;
}

/**
 * Drafts the next few pictures of a deck. One request at a time per deck: others are told to
 * ask again shortly, so two open browsers never spend the AI quota twice.
 */
export async function draftNextImages(params: {
  supabase: SupabaseClient;
  docId: string;
  retryFailed: boolean;
}): Promise<ImageDraftProgress> {
  const { supabase, docId, retryFailed } = params;
  const now = new Date().toISOString();
  const { data: lease, error: leaseErr } = await supabase
    .from("documents")
    .update({ draft_lease_until: new Date(Date.now() + LEASE_MS).toISOString() })
    .eq("id", docId)
    .or(`draft_lease_until.is.null,draft_lease_until.lt."${now}"`)
    .select("id");
  if (leaseErr) throw new Error(leaseErr.message);
  if (!lease || lease.length === 0) {
    return {
      ...(await summarize(supabase, docId)),
      updates: [],
      retryAfterSeconds: BUSY_RETRY_SECONDS,
      dailyLimitReached: false,
    };
  }

  try {
    if (retryFailed) {
      for (const row of await loadDraftRows(supabase, docId, "failed")) {
        await settle(supabase, row.id, "pending", { quality_note: null }, {}, "failed");
      }
    }

    const groups = new Map<string, DraftRow[]>();
    for (const row of await loadDraftRows(supabase, docId, "pending")) {
      const key = `${row.issue_type}:${text(row.region_meta?.image_sha256) || row.id}`;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }

    const updates: ImageDraftProgress["updates"] = [];
    const markFailed = async (rows: DraftRow[], qualityNote: string | null) => {
      for (const row of rows) {
        const changed = await settle(supabase, row.id, "failed", {
          quality_note: qualityNote,
          needs_manual_edit: true,
        });
        if (changed) {
          updates.push({
            id: row.id,
            patch: { draftState: "failed", qualityNote, needsManualEdit: true },
          });
        }
      }
    };

    const batch: { rows: DraftRow[]; crop: string; issue: IssueDraft }[] = [];
    for (const rows of [...groups.values()].slice(0, PICTURES_PER_REQUEST)) {
      const [first] = rows;
      const crop = await loadCrop(supabase, first);
      if (!crop) {
        await markFailed(rows, null);
        continue;
      }
      const meta = first.region_meta ?? {};
      batch.push({
        rows,
        crop,
        issue: {
          element_id: first.id,
          page_number: first.page_number,
          issue_type: first.issue_type,
          wcag_ref: first.wcag_ref,
          extraction_origin: "vision_llm_draft",
          region_meta: {},
          image_sha256: text(meta.image_sha256) || null,
          suggested_decorative: false,
          quality_note: text(meta.quality_note) || null,
          context_text: text(meta.context_caption) || null,
          crop_image_base64: crop,
          draft_latex: null,
          draft_alt_text: null,
          draft_heading: null,
          confidence_score: 1,
          needs_manual_edit: false,
        } as IssueDraft,
      });
    }

    let retryAfterSeconds: number | null = null;
    let dailyLimitReached = false;
    if (batch.length > 0) {
      const result = await draftImagesWithWorker(batch.map((b) => b.issue));
      dailyLimitReached = result.daily_limit_reached;
      retryAfterSeconds =
        result.remaining.length > 0
          ? Math.max(5, Math.ceil(result.retry_after_seconds ?? 30))
          : null;
      const remaining = new Set(result.remaining);
      const drafted = new Map(result.issues.map((i) => [i.element_id, i]));

      for (const { rows, crop, issue: sent } of batch) {
        const issue = drafted.get(sent.element_id);
        if (!issue || remaining.has(sent.element_id)) continue; // stays pending
        const note = text(issue.quality_note);
        const empty =
          !issue.draft_alt_text &&
          !issue.draft_latex &&
          !issue.suggested_decorative &&
          !issue.region_meta.ocr_text;
        if (empty || note.includes("vision_error:")) {
          await markFailed(rows, note || null);
          continue;
        }
        const latex = isFormulaIssue(issue.issue_type)
          ? await checkLatex(issue, crop)
          : null;
        for (const row of rows) {
          const patch = await applyDraft(supabase, row, issue, latex);
          if (patch) updates.push({ id: row.id, patch });
        }
      }
    }

    return {
      ...(await summarize(supabase, docId)),
      updates,
      retryAfterSeconds,
      dailyLimitReached,
    };
  } finally {
    await supabase
      .from("documents")
      .update({ draft_lease_until: null })
      .eq("id", docId);
  }
}
