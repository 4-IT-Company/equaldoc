"""
PDF accuracy benchmark: Before (parser at c5f8519) vs After (current apps/worker parser).

Usage (from the repo root, with the worker venv):
  apps/worker/.venv/Scripts/python evidence/pilot-pdf-accuracy/generate_corpus.py
  apps/worker/.venv/Scripts/python evidence/pilot-pdf-accuracy/run_benchmark.py \
      [--real PATH --real-label "Pitch deck, 33 slides, no equations"]

Writes benchmark_results.json and RESULTS.md next to this script.
Element matching: a ground-truth box counts as found when a predicted box
covers at least 20% of it. Vision is not called (parser-only benchmark).
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Sequence

HERE = Path(__file__).resolve().parent
WORKER = HERE.parents[1] / "apps" / "worker"
sys.path.insert(0, str(WORKER))

from parsers.pdf_parser import inspect_pdf as after_inspect  # noqa: E402


def _load_baseline():
    spec = importlib.util.spec_from_file_location("baseline_pdf_parser", HERE / "baseline_pdf_parser.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod.inspect_pdf


before_inspect = _load_baseline()


def _cover(gt: Sequence[float], pred: Sequence[float]) -> float:
    ix = max(0.0, min(gt[2], pred[2]) - max(gt[0], pred[0]))
    iy = max(0.0, min(gt[3], pred[3]) - max(gt[1], pred[1]))
    area = max((gt[2] - gt[0]) * (gt[3] - gt[1]), 1e-6)
    return ix * iy / area


def _bbox(issue) -> List[float]:
    return list(issue.region_meta.get("bbox") or [0, 0, 0, 0])


def score_corpus(inspect, decks: List[Dict[str, Any]], corpus_dir: Path) -> Dict[str, Any]:
    m = {
        "formula_total": 0, "formula_found": 0, "formula_crops_on_found": 0,
        "formula_issues": 0, "formula_issues_matching_gt": 0,
        "corrupted_total": 0, "corrupted_found": 0, "corrupted_labelled": 0,
        "prose_total": 0, "prose_flagged_as_formula": 0,
        "table_total": 0, "table_recovered": 0,
        "background_total": 0, "background_issues": 0,
        "figure_total": 0, "figure_found": 0,
        "scan_total": 0, "scan_flagged": 0,
        "issues_total": 0, "readiness": [], "seconds": 0.0,
    }
    for deck in decks:
        data = (corpus_dir / deck["file"]).read_bytes()
        t = time.perf_counter()
        res = inspect(data, deck["file"])
        m["seconds"] += time.perf_counter() - t
        m["issues_total"] += len(res.issues)
        m["readiness"].append(res.readiness_score_initial)
        els = deck["elements"]
        by_page: Dict[int, List] = {}
        for i in res.issues:
            by_page.setdefault(i.page_number, []).append(i)
        formulas = [i for i in res.issues if i.issue_type == "formula_bitmap"]
        m["formula_issues"] += len(formulas)
        math_gt = [e for e in els if e["kind"] in ("formula", "corrupted_formula")]
        for f in formulas:
            if any(e["page"] == f.page_number and _cover(e["bbox"], _bbox(f)) >= 0.2 for e in math_gt):
                m["formula_issues_matching_gt"] += 1

        for e in els:
            page_issues = by_page.get(e["page"], [])
            p_formulas = [i for i in page_issues if i.issue_type == "formula_bitmap"]
            if e["kind"] == "formula":
                m["formula_total"] += 1
                hits = [i for i in p_formulas if _cover(e["bbox"], _bbox(i)) >= 0.2]
                if hits:
                    m["formula_found"] += 1
                    m["formula_crops_on_found"] += len(hits)
            elif e["kind"] == "corrupted_formula":
                m["corrupted_total"] += 1
                hits = [i for i in p_formulas if _cover(e["bbox"], _bbox(i)) >= 0.2]
                if hits:
                    m["corrupted_found"] += 1
                    if any(getattr(i, "diagnostic_status", None) == "corrupted" for i in hits):
                        m["corrupted_labelled"] += 1
            elif e["kind"] == "prose_with_symbol":
                m["prose_total"] += 1
                if any(_cover(e["bbox"], _bbox(i)) >= 0.2 for i in p_formulas):
                    m["prose_flagged_as_formula"] += 1
            elif e["kind"] == "table":
                m["table_total"] += 1
                slide = res.slides[e["page"] - 1]
                tables = [b for b in slide.blocks if b.block_type == "table"]
                if any(len(b.headers or []) == e["cols"] and len(b.rows or []) == e["rows"] for b in tables):
                    m["table_recovered"] += 1
            elif e["kind"] == "decorative_background":
                m["background_total"] += 1
                if any(i.issue_type == "missing_alt" and _cover(e["bbox"], _bbox(i)) >= 0.9 for i in page_issues):
                    m["background_issues"] += 1
            elif e["kind"] == "figure":
                m["figure_total"] += 1
                if any(
                    i.issue_type == "missing_alt"
                    and _cover(e["bbox"], _bbox(i)) >= 0.5
                    and _cover(_bbox(i), e["bbox"]) >= 0.5  # region-specific, not the whole page
                    for i in page_issues
                ):
                    m["figure_found"] += 1
            elif e["kind"] == "scanned_page":
                m["scan_total"] += 1
                if any(i.issue_type == "image_only_slide" for i in page_issues):
                    m["scan_flagged"] += 1
    m["readiness"] = round(sum(m["readiness"]) / max(len(m["readiness"]), 1), 1)
    m["seconds"] = round(m["seconds"], 2)
    return m


def score_real(inspect, path: Path) -> Dict[str, Any]:
    t = time.perf_counter()
    res = inspect(path.read_bytes(), "real")
    secs = time.perf_counter() - t
    counts: Dict[str, int] = {}
    for i in res.issues:
        counts[i.issue_type] = counts.get(i.issue_type, 0) + 1
    tables = sum(1 for s in res.slides for b in s.blocks if b.block_type == "table")
    diag = res.stats.diagnostics.model_dump() if getattr(res.stats, "diagnostics", None) else None
    return {
        "pages": res.total_slides, "issues_total": len(res.issues), "issues_by_type": counts,
        "table_blocks": tables, "readiness": res.readiness_score_initial,
        "decorative_images": res.stats.decorative_images, "diagnostics": diag, "seconds": round(secs, 2),
    }


def pct(a: int, b: int) -> str:
    return f"{a}/{b} ({100.0 * a / b:.0f}%)" if b else "n/a"


def render_md(results: Dict[str, Any]) -> str:
    b, a = results["corpus"]["before"], results["corpus"]["after"]

    def frag(x):
        return f"{x['formula_crops_on_found'] / x['formula_found']:.2f}" if x["formula_found"] else "n/a"

    def prec(x):
        return pct(x["formula_issues_matching_gt"], x["formula_issues"])

    rows = [
        ("Formula recall (displayed formulas found)", pct(b["formula_found"], b["formula_total"]), pct(a["formula_found"], a["formula_total"])),
        ("Formula precision (formula issues that are real formulas)", prec(b), prec(a)),
        ("Crops per found formula (1.00 = no fragmentation)", frag(b), frag(a)),
        ("Corrupted formulas found", pct(b["corrupted_found"], b["corrupted_total"]), pct(a["corrupted_found"], a["corrupted_total"])),
        ("Corrupted formulas labelled `corrupted`", pct(b["corrupted_labelled"], b["corrupted_total"]), pct(a["corrupted_labelled"], a["corrupted_total"])),
        ("Prose with symbols wrongly flagged as formula", pct(b["prose_flagged_as_formula"], b["prose_total"]), pct(a["prose_flagged_as_formula"], a["prose_total"])),
        ("Tables recovered as one semantic table", pct(b["table_recovered"], b["table_total"]), pct(a["table_recovered"], a["table_total"])),
        ("Decorative page renders raised as missing-alt issues", pct(b["background_issues"], b["background_total"]), pct(a["background_issues"], a["background_total"])),
        ("Figures inside OCR'd slide renders located", pct(b["figure_found"], b["figure_total"]), pct(a["figure_found"], a["figure_total"])),
        ("Scanned pages flagged", pct(b["scan_flagged"], b["scan_total"]), pct(a["scan_flagged"], a["scan_total"])),
        ("Total issues raised", str(b["issues_total"]), str(a["issues_total"])),
        ("Mean readiness score", str(b["readiness"]), str(a["readiness"])),
        ("Parse time, all decks (s)", str(b["seconds"]), str(a["seconds"])),
    ]
    out = [
        "# PDF accuracy benchmark: Before vs After",
        "",
        f"Generated by `run_benchmark.py` on {results['generated_at']}.",
        f"Before = `pdf_parser.py` at commit `{results['baseline_commit']}` (Semifinal). After = current `apps/worker/parsers/pdf_parser.py`.",
        "Parser only; no Vision calls. Ground truth comes from `generate_corpus.py`.",
        "",
        f"## Synthetic corpus ({results['corpus']['decks']} decks, {results['corpus']['pages']} pages)",
        "",
        "| Metric | Before | After |",
        "| :--- | ---: | ---: |",
    ]
    out += [f"| {m} | {x} | {y} |" for m, x, y in rows]
    if results.get("real"):
        rb, ra = results["real"]["before"], results["real"]["after"]
        out += [
            "",
            f"## Real document: {results['real']['label']}",
            "",
            "| Metric | Before | After |",
            "| :--- | ---: | ---: |",
            f"| Issues raised | {rb['issues_total']} | {ra['issues_total']} |",
            f"| `formula_bitmap` issues | {rb['issues_by_type'].get('formula_bitmap', 0)} | {ra['issues_by_type'].get('formula_bitmap', 0)} |",
            f"| `missing_alt` issues | {rb['issues_by_type'].get('missing_alt', 0)} | {ra['issues_by_type'].get('missing_alt', 0)} |",
            f"| `missing_title` issues | {rb['issues_by_type'].get('missing_title', 0)} | {ra['issues_by_type'].get('missing_title', 0)} |",
            f"| Semantic tables recovered | {rb['table_blocks']} | {ra['table_blocks']} |",
            f"| Readiness score | {rb['readiness']} | {ra['readiness']} |",
            f"| Parse time (s) | {rb['seconds']} | {ra['seconds']} |",
        ]
        if ra.get("diagnostics"):
            d = ra["diagnostics"]
            out.append("")
            out.append(f"After diagnostics: corrupted {d['corrupted']}, needs fix {d['needs_fix']}, clean {d['clean']}.")
        if results["real"].get("note"):
            out += ["", results["real"]["note"]]
    out += [
        "",
        "## How to read this",
        "",
        "- Matching: a ground-truth element counts as found when a predicted region covers at least 20% of it (figures: 50% both ways, so a whole-page crop does not count).",
        "- The synthetic corpus is small and was written together with the new parser to exercise the failure modes it targets, so perfect scores there are regression evidence, not a general accuracy claim. The real-document section is the independent check.",
        "- Readiness is each parser's own score, so Before and After are not the same formula. After = clean checks / all checks, where checks are page titles, images, formulas, tables and corrupted text; paragraphs are not counted. The web app computes its own readiness from `stats` (images with alt, titled pages, verified equations), so its number differs; issue counts are the comparable figure.",
        "- Untagged PDFs have no semantic headings. A page counts as titled when its top block is clearly larger than the body text (>= 1.25x the median size); pages without such a block still raise one `missing_title` for confirmation.",
    ]
    return "\n".join(out) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--corpus", default=str(HERE / "corpus"))
    ap.add_argument("--real", default=None, help="Optional real PDF (not committed)")
    ap.add_argument("--real-label", default="Real PDF")
    ap.add_argument("--real-note", default=None)
    ap.add_argument("--out", default=str(HERE / "benchmark_results.json"), help="JSON output path")
    ap.add_argument("--md", default=str(HERE / "RESULTS.md"), help="Markdown output path")
    args = ap.parse_args()

    corpus = Path(args.corpus)
    gt = json.loads((corpus / "ground_truth.json").read_text(encoding="utf-8"))
    decks = gt["decks"]
    import pymupdf

    pages = sum(len(pymupdf.open(corpus / d["file"])) for d in decks)
    results: Dict[str, Any] = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M"),
        "baseline_commit": "c5f8519",
        "corpus": {
            "decks": len(decks), "pages": pages,
            "before": score_corpus(before_inspect, decks, corpus),
            "after": score_corpus(after_inspect, decks, corpus),
        },
    }
    if args.real:
        p = Path(args.real)
        results["real"] = {
            "label": args.real_label, "note": args.real_note,
            "before": score_real(before_inspect, p), "after": score_real(after_inspect, p),
        }
    Path(args.out).write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf-8")
    md = render_md(results)
    Path(args.md).write_text(md, encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
