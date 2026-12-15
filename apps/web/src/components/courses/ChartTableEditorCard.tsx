"use client";

import { useState } from "react";
import { Plus, Sparkles, Table2, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChartTableData } from "@/types/database";

export interface ChartTableEditorCardProps {
  documentId: string;
  courseId: string;
  slideNumber: number;
  slideTitle: string;
  contextText?: string | null;
  initialNote?: string | null;
  cropImageBase64?: string | null;
  value: ChartTableData | null;
  readOnly: boolean;
  onChange: (next: ChartTableData | null) => void;
  onStatusAnnouncement?: (message: string) => void;
}

export function ChartTableEditorCard({
  documentId,
  courseId,
  slideNumber,
  slideTitle,
  contextText,
  initialNote,
  cropImageBase64,
  value,
  readOnly,
  onChange,
  onStatusAnnouncement,
}: ChartTableEditorCardProps) {
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractNotice, setExtractNotice] = useState<{
    mode: "live_worker" | "manual_template" | "error";
    text: string;
  } | null>(null);

  const handleExtractFromWorker = async () => {
    if (readOnly) return;
    setIsExtracting(true);
    setExtractNotice(null);
    try {
      const res = await fetch("/api/documents/extract-chart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          courseId,
          slideIndex: slideNumber,
          caption: slideTitle || `Slide ${slideNumber} Chart Data`,
          contextText: contextText ?? slideTitle,
          cropImageBase64: cropImageBase64 ?? null,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        mode?: "live_worker" | "manual_template";
        status?: "ok" | "needs_manual_edit" | string;
        note?: string | null;
        notice?: string;
        error?: string;
        table?: ChartTableData;
      };
      if (!res.ok || !payload.table) {
        setExtractNotice({
          mode: "error",
          text: payload.error || "Could not extract chart table.",
        });
        return;
      }

      onChange(payload.table);
      const needsCheck =
        payload.mode !== "live_worker" ||
        payload.status === "needs_manual_edit" ||
        Boolean(payload.note);
      const mode: "live_worker" | "manual_template" = needsCheck
        ? "manual_template"
        : "live_worker";
      const noticeText =
        payload.mode === "live_worker"
          ? needsCheck
            ? `Verify numbers before publishing — AI flagged: ${payload.note || "estimated or incomplete chart cells"}.`
            : "Extracted live chart data from image. Verify headers and cell values below."
          : payload.notice ||
            "Starter semantic table created. Edit headers and values to match the slide chart.";
      setExtractNotice({ mode, text: noticeText });
      onStatusAnnouncement?.(noticeText);
    } catch {
      setExtractNotice({
        mode: "error",
        text: "Network error reaching chart extractor endpoint.",
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleCaptionChange = (caption: string) => {
    if (!value) return;
    onChange({ ...value, caption });
  };

  const handleHeaderChange = (colIdx: number, text: string) => {
    if (!value) return;
    const headers = value.headers.map((h, i) => (i === colIdx ? text : h));
    onChange({ ...value, headers });
  };

  const handleCellChange = (rowIdx: number, colIdx: number, text: string) => {
    if (!value) return;
    const rows = value.rows.map((r, ri) =>
      ri === rowIdx ? r.map((c, ci) => (ci === colIdx ? text : c)) : r
    );
    onChange({ ...value, rows });
  };

  const handleAddRow = () => {
    if (!value) return;
    const emptyRow = value.headers.map(() => "");
    onChange({ ...value, rows: [...value.rows, emptyRow] });
  };

  const handleRemoveRow = (rowIdx: number) => {
    if (!value || value.rows.length <= 1) return;
    onChange({
      ...value,
      rows: value.rows.filter((_, idx) => idx !== rowIdx),
    });
  };

  const handleAddColumn = () => {
    if (!value || value.headers.length >= 6) return;
    const nextColName = `Series ${value.headers.length}`;
    onChange({
      ...value,
      headers: [...value.headers, nextColName],
      rows: value.rows.map((r) => [...r, "0"]),
    });
  };

  const handleRemoveColumn = (colIdx: number) => {
    if (!value || value.headers.length <= 2) return;
    onChange({
      ...value,
      headers: value.headers.filter((_, idx) => idx !== colIdx),
      rows: value.rows.map((r) => r.filter((_, idx) => idx !== colIdx)),
    });
  };

  return (
    <div className="mt-4 rounded-[14px] border border-[#E4E2DC] bg-[#FAF9F5] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#E6F2F4] text-[#0B5D6B]">
            <Table2 aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[0.8125rem] font-bold text-[#16181A]">
              Semantic Chart Data Table (P1-01 • WCAG 1.3.1)
            </div>
            <p className="text-[0.75rem] text-[#5C646D]">
              Pairs an accessible HTML table below the figure so screen-reader learners inspect exact numeric values.
            </p>
          </div>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => void handleExtractFromWorker()}
              className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-[9px] border border-[#0B5D6B]/30 bg-white px-3 py-1.5 text-[0.75rem] font-semibold text-[#0B5D6B] transition-colors hover:border-[#0B5D6B] hover:bg-[#E6F2F4]/60 disabled:opacity-60"
            >
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
              <span>
                {isExtracting
                  ? "Extracting..."
                  : value
                    ? "Re-Extract Chart Table"
                    : "Extract Chart Data Table"}
              </span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setExtractNotice(null);
                }}
                aria-label="Remove attached semantic data table"
                className="inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1 rounded-[9px] border border-[#D4D1C9] bg-white px-2.5 py-1.5 text-[0.75rem] font-semibold text-[#5C646D] transition-colors hover:border-[#DC2626]/40 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
              >
                <X aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Clear Table</span>
              </button>
            )}
          </div>
        )}
      </div>

      {(extractNotice || (value && initialNote)) && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "mt-3 rounded-[10px] border px-3 py-2 text-[0.75rem] font-medium",
            extractNotice?.mode === "live_worker"
              ? "border-[#0A7A5B]/25 bg-[#ECFDF5] text-[#0A5C44]"
              : extractNotice?.mode === "error"
                ? "border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]"
                : "border-[#D97706]/30 bg-[#FEF3C7]/60 text-[#92400E]"
          )}
        >
          {extractNotice?.text ||
            `Check chart numbers before publishing (${initialNote}).`}
        </div>
      )}

      {value && (
        <div className="mt-3 space-y-3 rounded-[12px] border border-[#E4E2DC] bg-white p-3.5">
          <div>
            <label
              htmlFor="chart-table-caption"
              className="block font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.04em] text-[#5C646D]"
            >
              Table Caption (&lt;caption&gt;)
            </label>
            <input
              id="chart-table-caption"
              type="text"
              readOnly={readOnly}
              value={value.caption}
              onChange={(e) => handleCaptionChange(e.target.value)}
              placeholder="e.g., Quarterly Precision Comparison Across Math Parsers"
              className={cn(
                "mt-1 min-h-[2.25rem] w-full rounded-[8px] border border-[#D4D1C9] bg-white px-3 py-1.5 text-[0.8125rem] text-[#16181A] focus:border-[#0B5D6B]",
                readOnly && "bg-[#FAF9F5] text-[#5C646D]"
              )}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[0.8125rem]">
              <thead>
                <tr className="border-b border-[#E4E2DC]">
                  {value.headers.map((header, colIdx) => (
                    <th key={`hdr-${colIdx}`} className="pb-2 pr-2 font-normal">
                      <div className="flex items-center gap-1">
                        <input
                          id={`chart-header-${colIdx}`}
                          name={`chartHeader_${colIdx}`}
                          type="text"
                          readOnly={readOnly}
                          value={header}
                          aria-label={`Column ${colIdx + 1} header`}
                          onChange={(e) =>
                            handleHeaderChange(colIdx, e.target.value)
                          }
                          className={cn(
                            "min-h-[2.125rem] w-full min-w-[7rem] rounded-[7px] border border-[#0B5D6B]/30 bg-[#FAF9F5] px-2.5 py-1 text-[0.75rem] font-bold text-[#16181A] focus:border-[#0B5D6B]",
                            readOnly && "text-[#5C646D]"
                          )}
                        />
                        {!readOnly && value.headers.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveColumn(colIdx)}
                            aria-label={`Remove column ${colIdx + 1}`}
                            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-transparent text-[#5C646D] hover:border-[#DC2626]/30 hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  {!readOnly && <th className="w-9 pb-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE4]">
                {value.rows.map((row, rowIdx) => (
                  <tr key={`row-${rowIdx}`}>
                    {value.headers.map((_, colIdx) => (
                      <td key={`cell-${rowIdx}-${colIdx}`} className="py-1.5 pr-2">
                        <input
                          id={`chart-cell-${rowIdx}-${colIdx}`}
                          name={`chartCell_${rowIdx}_${colIdx}`}
                          type="text"
                          readOnly={readOnly}
                          value={row[colIdx] ?? ""}
                          aria-label={`Row ${rowIdx + 1}, Column ${colIdx + 1} value`}
                          onChange={(e) =>
                            handleCellChange(rowIdx, colIdx, e.target.value)
                          }
                          className={cn(
                            "min-h-[2.125rem] w-full min-w-[7rem] rounded-[7px] border border-[#D4D1C9] bg-white px-2.5 py-1 text-[0.8125rem] text-[#16181A] focus:border-[#0B5D6B]",
                            readOnly && "bg-[#FAF9F5] text-[#5C646D]"
                          )}
                        />
                      </td>
                    ))}
                    {!readOnly && (
                      <td className="py-1.5 text-right">
                        <button
                          type="button"
                          disabled={value.rows.length <= 1}
                          onClick={() => handleRemoveRow(rowIdx)}
                          aria-label={`Remove row ${rowIdx + 1}`}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[7px] border border-transparent text-[#5C646D] hover:border-[#DC2626]/30 hover:bg-[#FEF2F2] hover:text-[#991B1B] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEAE4] pt-2.5">
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1 rounded-[7px] border border-[#D4D1C9] bg-[#FAF9F5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] hover:border-[#0B5D6B] hover:text-[#0B5D6B]"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
              <button
                type="button"
                disabled={value.headers.length >= 6}
                onClick={handleAddColumn}
                className="inline-flex min-h-[2rem] cursor-pointer items-center gap-1 rounded-[7px] border border-[#D4D1C9] bg-[#FAF9F5] px-2.5 py-1 text-[0.75rem] font-semibold text-[#16181A] hover:border-[#0B5D6B] hover:text-[#0B5D6B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Add Column</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
