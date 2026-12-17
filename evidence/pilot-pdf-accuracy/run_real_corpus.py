"""
Aggregate-only stress test of the parsers on a folder of real course materials.

The documents themselves are private and are never committed. This script prints and stores
only totals per document kind: no file names, page text or images, so the output is safe to
commit as evidence.

    python run_real_corpus.py --src "path/to/materials" [--out real_corpus_results.json]

Formula proxy ground truth (Word-exported PDFs only): a text line whose characters are at
least 60% in a Cambria font (Cambria Math or Cambria Italic; the body uses another font) is a
typeset equation. Lines that sit side by side with other lines in one block (table cells) are
excluded with a geometry check written here, independent of the parser under test. The proxy
only covers equations typed in Cambria; formula precision still needs a person to look at the
crops; record that with --note.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import sys
import time
from pathlib import Path
from statistics import mean
from typing import Any, Dict, List

import pymupdf

HERE = Path(__file__).resolve().parent
WORKER = HERE.parents[1] / "apps" / "worker"
sys.path.insert(0, str(WORKER))

from parsers.pdf_parser import inspect_pdf  # noqa: E402
from parsers.pptx_parser import inspect_pptx  # noqa: E402

_spec = importlib.util.spec_from_file_location("baseline_pdf_parser", HERE / "baseline_pdf_parser.py")
baseline = importlib.util.module_from_spec(_spec)  # type: ignore[arg-type]
_spec.loader.exec_module(baseline)  # type: ignore[union-attr]


def pdf_kind(doc: "pymupdf.Document") -> str:
    """Classify how a PDF was produced, from its metadata and first page."""
    meta = doc.metadata or {}
    producer = f"{meta.get('creator', '')} {meta.get('producer', '')}".lower()
    if "word" in producer:
        return "pdf_word"
    if "powerpoint" in producer:
        return "pdf_powerpoint"
    if any(k in producer for k in ("skia", "chrome", "chromium", "firefox")):
        return "pdf_browser"
    return "pdf_other"


def summarize(res: Any, secs: float) -> Dict[str, Any]:
    by_type: Dict[str, int] = {}
    for i in res.issues:
        by_type[i.issue_type] = by_type.get(i.issue_type, 0) + 1
    diag = getattr(res.stats, "diagnostics", None)
    return {
        "pages": res.total_slides,
        "issues": len(res.issues),
        "by_type": by_type,
        "tables": sum(1 for s in res.slides for b in s.blocks if b.block_type == "table"),
        "readiness": res.readiness_score_initial,
        "secs": secs,
        "diag": diag.model_dump() if diag else None,
        "formula_boxes": [
            (i.page_number, i.region_meta.get("bbox")) for i in res.issues if i.issue_type == "formula_bitmap"
        ],
    }


def side_by_side(boxes: List[tuple]) -> bool:
    """True when the block's lines share one row (cells), checked independently of the parser."""
    if len(boxes) < 2:
        return False
    ys = [(b[1] + b[3]) / 2 for b in boxes]
    h = min(b[3] - b[1] for b in boxes)
    return max(ys) - min(ys) < 0.5 * h


def cambria_lines(doc: "pymupdf.Document") -> List[tuple]:
    """(page, bbox) of displayed equation lines by the Cambria proxy, table cells excluded."""
    out = []
    for pg in doc:
        for b in pg.get_text("dict")["blocks"]:
            if b["type"] != 0:
                continue
            boxes = [tuple(ln["bbox"]) for ln in b["lines"] if "".join(s["text"] for s in ln["spans"]).strip()]
            if side_by_side(boxes):
                continue
            for ln in b["lines"]:
                spans = [s for s in ln["spans"] if s["text"].strip()]
                txt = "".join(s["text"] for s in spans).strip()
                if len(txt) < 3:
                    continue
                cm = sum(len(s["text"]) for s in spans if "cambria" in s["font"].lower())
                if cm >= 0.6 * len(txt):
                    fonts = sorted({s["font"] for s in spans if "cambria" in s["font"].lower()})
                    font = "Cambria italic with Cambria Math symbols" if any("math" in f.lower() for f in fonts) else "Cambria italic only"
                    out.append((pg.number + 1, tuple(ln["bbox"]), font))
    return out


def covered(page: int, bbox: tuple, boxes: List[tuple]) -> bool:
    lx0, ly0, lx1, ly1 = bbox
    area = max((lx1 - lx0) * (ly1 - ly0), 1e-6)
    for p, d in boxes:
        if p != page or not d:
            continue
        ix = max(0.0, min(lx1, d[2]) - max(lx0, d[0]))
        iy = max(0.0, min(ly1, d[3]) - max(ly0, d[1]))
        if ix * iy >= 0.5 * area:
            return True
    return False


def run(src: Path) -> Dict[str, Any]:
    groups: Dict[str, Dict[str, Any]] = {}
    proxy = {"lines": 0, "before": 0, "after": 0, "files_with_lines": 0, "fonts": {}}
    crashes = 0
    for path in sorted(p for p in src.rglob("*") if p.suffix.lower() in (".pdf", ".pptx")):
        data = path.read_bytes()
        try:
            if path.suffix.lower() == ".pptx":
                kind = "pptx"
                t = time.perf_counter()
                after = summarize(inspect_pptx(data, "doc.pptx"), time.perf_counter() - t)
                before = None
            else:
                doc = pymupdf.open(stream=data, filetype="pdf")
                kind = pdf_kind(doc)
                t = time.perf_counter()
                after = summarize(inspect_pdf(data, "doc.pdf"), time.perf_counter() - t)
                t = time.perf_counter()
                before = summarize(baseline.inspect_pdf(data, "doc.pdf"), time.perf_counter() - t)
                if kind == "pdf_word":
                    found = cambria_lines(doc)
                    proxy["files_with_lines"] += bool(found)
                    for page, bbox, font in found:
                        proxy["fonts"][font] = proxy["fonts"].get(font, 0) + 1
                        proxy["lines"] += 1
                        proxy["after"] += covered(page, bbox, after["formula_boxes"])
                        proxy["before"] += covered(page, bbox, before["formula_boxes"])
        except Exception:  # noqa: BLE001 - a crash is a result here
            crashes += 1
            continue
        g = groups.setdefault(kind, {"files": 0, "pages": 0, "after": [], "before": []})
        g["files"] += 1
        g["pages"] += after["pages"]
        g["after"].append(after)
        if before:
            g["before"].append(before)

    def agg(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
        if not rows:
            return {}
        types = sorted({t for r in rows for t in r["by_type"]})
        diag_keys = ("corrupted", "needs_fix", "clean")
        out = {
            "issues": sum(r["issues"] for r in rows),
            "by_type": {t: sum(r["by_type"].get(t, 0) for r in rows) for t in types},
            "tables": sum(r["tables"] for r in rows),
            "mean_readiness": round(mean(r["readiness"] for r in rows), 1),
            "parse_secs_total": round(sum(r["secs"] for r in rows), 1),
            "parse_secs_max": round(max(r["secs"] for r in rows), 1),
        }
        if all(r["diag"] for r in rows):
            out["diagnostics"] = {k: sum(r["diag"][k] for r in rows) for k in diag_keys}
        return out

    return {
        "files": sum(g["files"] for g in groups.values()),
        "crashes": crashes,
        "groups": {
            k: {"files": g["files"], "pages": g["pages"], "after": agg(g["after"]), "before": agg(g["before"])}
            for k, g in sorted(groups.items())
        },
        "formula_proxy_word_pdfs": proxy,
    }


KIND_LABEL = {
    "pptx": "PowerPoint decks (.pptx)",
    "pdf_word": "Word-exported PDF modules",
    "pdf_powerpoint": "PowerPoint-exported PDFs (untagged)",
    "pdf_browser": "Browser-printed slide PDFs (each page one image plus a text footer)",
    "pdf_other": "PDFs without producer metadata",
}


def to_markdown(res: Dict[str, Any], notes: List[str]) -> str:
    lines = [
        "## Real course materials (aggregate only)",
        "",
        f"{res['files']} lecture files from five IT courses, parsed locally. Crashes: {res['crashes']}. "
        "File names, text and images are not recorded.",
        "",
        "| Kind | Files | Pages | Issues before | Issues after | formula_bitmap before | formula_bitmap after "
        "| Tables after | Mean readiness before | Mean readiness after | Parse time after (s, total / max file) |",
        "| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for kind, g in res["groups"].items():
        a, b = g["after"], g["before"]
        lines.append(
            f"| {KIND_LABEL.get(kind, kind)} | {g['files']} | {g['pages']} | {b.get('issues', '-')} | {a['issues']} "
            f"| {b.get('by_type', {}).get('formula_bitmap', '-') if b else '-'} | {a['by_type'].get('formula_bitmap', 0)} "
            f"| {a['tables']} | {b.get('mean_readiness', '-')} | {a['mean_readiness']} "
            f"| {a['parse_secs_total']} / {a['parse_secs_max']} |"
        )
    lines += ["", "Issues after, by type:", ""]
    for kind, g in res["groups"].items():
        parts = ", ".join(f"{t} {n}" for t, n in g["after"]["by_type"].items())
        lines.append(f"- {KIND_LABEL.get(kind, kind)}: {parts or 'none'}")
    p = res["formula_proxy_word_pdfs"]
    if p["lines"]:
        lines += [
            "",
            f"Formula recall on the Word-exported modules (Cambria proxy: {p['lines']} displayed equation lines "
            f"in {p['files_with_lines']} of the Word files; by font: "
            + ", ".join(f"{k} {v}" for k, v in sorted(p["fonts"].items()))
            + f"): before {p['before']}/{p['lines']} ({100 * p['before'] / p['lines']:.0f}%), "
            f"after {p['after']}/{p['lines']} ({100 * p['after'] / p['lines']:.0f}%).",
        ]
    if notes:
        lines += [""] + [f"- {n}" for n in notes]
    return "\n".join(lines) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="Folder of real PDFs/PPTX (not committed)")
    ap.add_argument("--out", default=str(HERE / "real_corpus_results.json"))
    ap.add_argument("--md", default=str(HERE / "REAL_CORPUS.md"))
    ap.add_argument("--note", action="append", default=[], help="Hand-checked findings to append")
    args = ap.parse_args()
    res = run(Path(args.src))
    res["notes"] = args.note
    Path(args.out).write_text(json.dumps(res, indent=2), encoding="utf-8")
    md = to_markdown(res, args.note)
    Path(args.md).write_text("# Equadoc parser on real lecture materials\n\n" + md, encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    print(md)


if __name__ == "__main__":
    main()
