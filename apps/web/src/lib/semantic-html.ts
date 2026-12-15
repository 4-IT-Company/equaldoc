import type { ChartTableData } from "@/types/database";

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normalizeChartTable(raw: unknown): ChartTableData | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.headers) || !Array.isArray(obj.rows)) return null;

  const headers = obj.headers.map((h) => String(h ?? ""));
  const rows = obj.rows
    .filter((r): r is unknown[] => Array.isArray(r))
    .map((r) => headers.map((_, idx) => String(r[idx] ?? "")));

  if (headers.length === 0) return null;
  return {
    caption:
      typeof obj.caption === "string" && obj.caption.trim()
        ? obj.caption.trim()
        : "Chart Data Table",
    headers,
    rows,
  };
}

/**
 * Generates WCAG 1.3.1 semantic `<table class="equadoc-data-table">` markup
 * with escaped caption, `<th scope="col">`, and table cells.
 */
export function buildSemanticTableHtml(table: ChartTableData): string {
  const thCells = table.headers
    .map((h) => `<th scope="col">${escapeHtml(h)}</th>`)
    .join("");
  const bodyRows = table.rows
    .map((row) => {
      const tds = table.headers
        .map((_, idx) => `<td>${escapeHtml(row[idx] ?? "")}</td>`)
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("");

  return `<table class="equadoc-data-table"><caption>${escapeHtml(table.caption)}</caption><thead><tr>${thCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}
