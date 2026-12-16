/**
 * One readiness definition for upload, review and reload (same as the worker's
 * schemas.readiness_from_stats): checks are every formula, every image and every
 * slide title; readiness = passed checks / all checks.
 *
 * Each worker issue carries region_meta.checks: how many failing checks verifying it
 * settles (a logo repeated on 5 slides settles 5 images; a scanned PDF page settles its
 * pictures and its title). Readiness is therefore recomputed from the document totals and
 * the items still unverified, never by +1/-1 steps, and reaches 100 once every item is
 * verified.
 */

import type { DocumentInspectionItem } from "@/lib/mock-data";
import { isFormulaIssue } from "@/types/database";

export interface ReadinessChecks {
  equations: number;
  images: number;
  titles: number;
}

export interface ReadinessSummary {
  readinessScore: number;
  equationsVerified: number;
  imagesWithAltVerified: number;
  headingsVerified: number;
}

const KINDS = ["equations", "images", "titles"] as const;

function count(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Reads a checks object written by the worker or stored in region_meta. */
export function parseChecks(raw: unknown): ReadinessChecks | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (!KINDS.some((k) => k in r)) return undefined;
  return { equations: count(r.equations), images: count(r.images), titles: count(r.titles) };
}

export function checkTotalsFromStats(
  stats: { omml_formulas: number; bitmap_formulas: number; total_images: number },
  totalSlides: number
): ReadinessChecks {
  return {
    equations: count(stats.omml_formulas) + count(stats.bitmap_formulas),
    images: count(stats.total_images),
    titles: count(totalSlides),
  };
}

/** Checks an item settles; items stored before region_meta.checks existed use their type. */
export function itemChecks(item: Pick<DocumentInspectionItem, "issueType" | "checks" | "occurrences">): ReadinessChecks {
  if (item.checks) return item.checks;
  if (isFormulaIssue(item.issueType)) return { equations: 1, images: 0, titles: 0 };
  if (item.issueType === "missing_title") return { equations: 0, images: 0, titles: 1 };
  if (item.issueType === "missing_alt") {
    return { equations: 0, images: Math.max(1, count(item.occurrences)), titles: 0 };
  }
  return { equations: 0, images: 1, titles: 0 };
}

export function computeReadiness(
  totals: ReadinessChecks,
  items: readonly Pick<DocumentInspectionItem, "issueType" | "checks" | "occurrences" | "status">[]
): ReadinessSummary {
  const missing: ReadinessChecks = { equations: 0, images: 0, titles: 0 };
  for (const item of items) {
    if (item.status === "verified") continue;
    const c = itemChecks(item);
    for (const k of KINDS) missing[k] += c[k];
  }
  const passed = {} as ReadinessChecks;
  for (const k of KINDS) passed[k] = Math.max(0, totals[k] - Math.min(totals[k], missing[k]));
  const all = totals.equations + totals.images + totals.titles;
  const ok = passed.equations + passed.images + passed.titles;
  return {
    readinessScore: all > 0 ? Math.round((ok / all) * 100) : 100,
    equationsVerified: passed.equations,
    imagesWithAltVerified: passed.images,
    headingsVerified: passed.titles,
  };
}
