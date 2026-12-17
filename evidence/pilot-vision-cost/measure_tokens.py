"""
Live Gemini token, cost, latency and quality comparison on synthetic inputs only.

Runs the worker's real Vision code path (same prompts, crops and settings as production) on:
  - the 3 synthetic PDF decks from evidence/pilot-pdf-accuracy/generate_corpus.py,
  - the synthetic STEM demo deck (PPTX and PDF) from evidence/pilot-formula/artifacts,
  - 3 synthetic charts with known values (P1-01 chart -> table),
  - 5 broken LaTeX strings with a known repair (1x self-correction retry),
once per configuration, with an empty cache so every call is billed and counted.

No real lecture material is sent to Gemini. Needs GEMINI_API_KEY (read by the worker's Settings
from apps/worker/.env). Costs a few US cents per configuration.

    python measure_tokens.py                      # default configs, writes results JSON + RESULTS.md
    python measure_tokens.py --configs gemini-3.8-flash:low
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import copy
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
import time
from datetime import date
from pathlib import Path
from statistics import mean, median
from typing import Any, Dict, List, Optional, Tuple

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
WORKER = ROOT / "apps" / "worker"
sys.path.insert(0, str(WORKER))
sys.path.insert(0, str(ROOT / "evidence" / "pilot-pdf-accuracy"))

from PIL import Image, ImageDraw, ImageFont  # noqa: E402

import generate_corpus  # noqa: E402
from config import Settings  # noqa: E402
from parsers.pdf_parser import inspect_pdf  # noqa: E402
from parsers.pptx_parser import inspect_pptx  # noqa: E402
from services.vision import VisionCache, VisionService  # noqa: E402

DEFAULT_CONFIGS = ["gemini-3.8-flash:default", "gemini-3.8-flash:low", "gemini-3.5-flash-lite:default"]

# USD per 1M tokens, Gemini API paid tier, standard (non-batch). Output includes thinking tokens.
# Source: https://ai.google.dev/gemini-api/docs/pricing (read 2026-12-17).
PRICES: Dict[str, List[Dict[str, Any]]] = {
    "gemini-3.8-flash": [
        {"period": "until 2026-12-31", "input": 0.75, "output": 3.75},
        {"period": "from 2027-01-01", "input": 1.50, "output": 7.50},
    ],
    "gemini-3.5-flash-lite": [{"period": "current", "input": 0.30, "output": 2.50}],
}

# Expected LaTeX per synthetic formula variant (generate_corpus.py), compared after normalisation.
FORMULA_EXPECTED: Dict[str, List[str]] = {
    "math_font": [r"\alpha+\beta=\gamma"],
    "superscript_no_math_font": [r"E=mc^2+p^2"],
    "fraction_split_blocks": [r"f(x)=\frac{a+b}{2c}"],
    "integral_with_limits": [r"\int_0^1 3x\,dx=3/2", r"\int_0^1 3x\,dx=\frac{3}{2}"],
    "multiline_system": [r"y=2x+1\\y=3x-4"],
    # The exported-text formula whose integral sign became U+0DB1: Vision should rebuild it.
    "corrupted": [r"L=L_1+L_2=\int_0^1 3x\,dx=19/6", r"L=L1+L2=\int_0^1 3x\,dx=19/6",
                  r"L=L_1+L_2=\int_0^1 3x\,dx=\frac{19}{6}"],
}

CHARTS = [
    {
        "id": "bar_labelled",
        "kind": "bar",
        "title": "Students per lab session",
        "categories": ["Mon", "Tue", "Wed", "Thu"],
        "values": [12, 30, 18, 25],
        "value_labels": True,
    },
    {
        "id": "bar_gridlines_only",
        "kind": "bar",
        "title": "Average quiz score",
        "categories": ["Quiz 1", "Quiz 2", "Quiz 3", "Quiz 4", "Quiz 5"],
        "values": [63, 78, 71, 86, 92],  # between gridlines: the model has to estimate
        "value_labels": False,
    },
    {
        "id": "line_labelled",
        "kind": "line",
        "title": "Reactor temperature (C)",
        "categories": ["0 s", "10 s", "20 s", "30 s", "40 s", "50 s"],
        "values": [20, 35, 47, 55, 60, 62],
        "value_labels": True,
    },
]

RETRY_CASES = [
    {"failed": r"\frac{1}{2", "expected": [r"\frac{1}{2}"]},
    {"failed": r"x^{2 + y^{2} = r^2", "expected": [r"x^{2}+y^{2}=r^2", r"x^2+y^2=r^2"]},
    {"failed": r"\sqrt{b^2 - 4ac", "expected": [r"\sqrt{b^2-4ac}"]},
    {"failed": r"\left( a + b = c", "expected": [r"\left(a+b\right)=c", r"(a+b)=c", r"\left(a+b=c\right)"]},
    {"failed": r"\int_0^1 x \, dx}", "expected": [r"\int_0^1 x\,dx"]},
]

TEMML = ROOT / "evidence" / "pilot-formula" / "verify_temml.mjs"


# ---------------------------------------------------------------- helpers

def norm_latex(s: str) -> str:
    """Loose canonical form: drops spacing commands, sizing, braces and whitespace."""
    s = re.sub(r"\s+", " ", s or "")
    s = s.replace("\\\\", "\n")  # protect LaTeX line breaks from the spacing rule below
    s = re.sub(r"\\begin\{(aligned|array|cases|gathered|align\*?|split)\}(\{[^}]*\})?", "", s)
    s = re.sub(r"\\end\{(aligned|array|cases|gathered|align\*?|split)\}", "", s)
    s = re.sub(r"\\(displaystyle|limits|left|right|mathrm|text|operatorname)", "", s)
    s = re.sub(r"\\[,;:! ]|\\quad|\\qquad|&", "", s)
    s = s.replace("\\dfrac", "\\frac").replace("\\tfrac", "\\frac")
    s = s.replace("\n", "|")
    s = re.sub(r"[\s{}]", "", s)
    return s


def latex_matches(draft: str, expected: List[str]) -> bool:
    d = norm_latex(draft)
    return any(d == norm_latex(e) for e in expected)


def temml_valid(latexes: List[str]) -> Optional[List[bool]]:
    if not latexes:
        return []
    items = [{"id": str(i), "latex": s, "displayMode": True} for i, s in enumerate(latexes)]
    try:
        out = subprocess.run(
            ["node", str(TEMML)], input=json.dumps(items), capture_output=True,
            text=True, encoding="utf-8", cwd=str(TEMML.parent), timeout=60,
        )
        res = json.loads(out.stdout)
    except Exception:
        return None
    bad = {f["id"] for f in res.get("failures", [])}
    return [str(i) not in bad for i in range(len(latexes))]


def cover(a: List[float], b: List[float]) -> float:
    """Fraction of box a covered by box b."""
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    area = max(1e-9, (a[2] - a[0]) * (a[3] - a[1]))
    return ix * iy / area


def pctl(xs: List[float], q: float) -> float:
    if not xs:
        return 0.0
    xs = sorted(xs)
    k = min(len(xs) - 1, max(0, round(q * (len(xs) - 1))))
    return xs[k]


def draw_chart(spec: Dict[str, Any]) -> bytes:
    W, H, L, R, T, B = 900, 560, 90, 40, 70, 80
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("arial.ttf", 20)
        small = ImageFont.truetype("arial.ttf", 16)
    except OSError:
        font = small = ImageFont.load_default()
    vmax = 100 if max(spec["values"]) > 60 else 40
    pw, ph = W - L - R, H - T - B
    d.text((L, 20), spec["title"], fill="black", font=font)
    for tick in range(0, vmax + 1, 10 if vmax <= 40 else 20):
        y = T + ph - ph * tick / vmax
        d.line((L, y, W - R, y), fill=(220, 220, 220))
        d.text((L - 45, y - 9), str(tick), fill="black", font=small)
    d.line((L, T, L, T + ph), fill="black", width=2)
    d.line((L, T + ph, W - R, T + ph), fill="black", width=2)
    n = len(spec["values"])
    step = pw / n
    pts = []
    for i, (cat, v) in enumerate(zip(spec["categories"], spec["values"])):
        cx = L + step * (i + 0.5)
        y = T + ph - ph * v / vmax
        if spec["kind"] == "bar":
            d.rectangle((cx - step * 0.3, y, cx + step * 0.3, T + ph), fill=(52, 101, 164))
        pts.append((cx, y))
        d.text((cx - 25, T + ph + 12), cat, fill="black", font=small)
        if spec["value_labels"]:
            d.text((cx - 10, y - 26), str(v), fill="black", font=small)
    if spec["kind"] == "line":
        d.line(pts, fill=(196, 60, 40), width=3)
        for x, y in pts:
            d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=(196, 60, 40))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def score_chart(table: Dict[str, Any], spec: Dict[str, Any]) -> Dict[str, Any]:
    """Matches rows by category label; error = mean |extracted - true| / true over matched rows."""
    rows = table.get("rows") or []
    truth = {c.lower().replace(" ", ""): v for c, v in zip(spec["categories"], spec["values"])}
    errs, matched = [], 0
    for r in rows:
        if len(r) < 2:
            continue
        key = str(r[0]).lower().replace(" ", "")
        if key not in truth:
            continue
        try:
            val = float(re.sub(r"[^0-9.\-]", "", str(r[1])))
        except ValueError:
            continue
        matched += 1
        errs.append(abs(val - truth[key]) / truth[key])
    return {
        "categories_found": matched,
        "categories_total": len(truth),
        "mean_abs_pct_error": round(100 * mean(errs), 1) if errs else None,
        "needs_manual_edit": bool(table.get("needs_manual_edit")),
    }


# ---------------------------------------------------------------- inputs

def load_decks(tmp: Path) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    gt = generate_corpus.build(tmp / "corpus", 3)
    files = sorted((tmp / "corpus").glob("deck_*.pdf"))
    art = ROOT / "evidence" / "pilot-formula" / "artifacts"
    files += [art / "synthetic_stem_demo.pptx", art / "synthetic_stem_demo.pdf"]
    decks = []
    for f in files:
        parser = inspect_pptx if f.suffix == ".pptx" else inspect_pdf
        res = parser(f.read_bytes(), f.stem)
        decks.append({"name": f.name, "slides": res.total_slides, "issues": res.issues})
    gt_by_file = {d["file"]: d for d in gt["decks"]}
    return decks, gt_by_file


def formula_variants(issue: Any, gt_deck: Optional[Dict[str, Any]]) -> List[str]:
    """Ground-truth formulas this crop covers, left to right (a crop can hold more than one)."""
    if not gt_deck:
        return []
    box = list(issue.region_meta.get("bbox") or [0, 0, 0, 0])
    hits = []
    for e in gt_deck.get("elements", []):
        if e.get("page") != issue.page_number or cover(e["bbox"], box) < 0.2:
            continue
        if e.get("kind") == "formula":
            hits.append((e["bbox"][1] // 40, e["bbox"][0], e.get("variant")))
        elif e.get("kind") == "corrupted_formula":
            hits.append((e["bbox"][1] // 40, e["bbox"][0], "corrupted"))
    return [v for _, _, v in sorted(hits)]


def expected_for(variants: List[str]) -> Optional[List[str]]:
    """Accepted LaTeX for a crop: every combination of the covered formulas' accepted forms, in order."""
    if not variants or any(v not in FORMULA_EXPECTED for v in variants):
        return None
    combos = [""]
    for v in variants:
        combos = [c + e for c in combos for e in FORMULA_EXPECTED[v]]
    return combos


# ---------------------------------------------------------------- one configuration

async def run_config(model: str, level: str, decks, gt_by_file, cache_dir: Path) -> Dict[str, Any]:
    cfg = Settings(
        vision_provider="gemini",
        vision_model=model,
        vision_thinking_level="" if level == "default" else level,
        vision_fallback_model="",  # measure each configuration alone
        vision_cache_dir=str(cache_dir),
    )
    if cfg.effective_vision_provider != "gemini":
        raise SystemExit("GEMINI_API_KEY is not set (apps/worker/.env): nothing to measure.")
    svc = VisionService(cfg)

    calls: List[Dict[str, Any]] = []
    record = svc._record_usage
    current = {"task": None, "t0": 0.0}

    def rec(task: str, meta: Dict[str, Any], model: Optional[str] = None) -> None:
        record(task, meta, model)
        calls.append({
            "task": task,
            "input": int(meta.get("promptTokenCount") or 0),
            "output": int(meta.get("candidatesTokenCount") or 0),
            "thoughts": int(meta.get("thoughtsTokenCount") or 0),
            "total": int(meta.get("totalTokenCount") or 0),
        })

    svc._record_usage = rec  # type: ignore[method-assign]
    original_call = svc._call_gemini_json
    latencies: List[float] = []

    async def timed(*args, **kwargs):
        t0 = time.perf_counter()
        try:
            return await original_call(*args, **kwargs)
        finally:
            latencies.append(time.perf_counter() - t0)

    svc._call_gemini_json = timed  # type: ignore[method-assign]

    deck_rows, formula_rows, alt_rows = [], [], []
    errors: List[str] = []
    for d_i, deck in enumerate(decks):
        # Each deck starts cold, as a first upload would: no hits from the other synthetic decks.
        svc.cache = VisionCache(cache_dir / f"deck_{d_i}")
        issues = copy.deepcopy(deck["issues"])
        n_before = len(calls)
        t0 = time.perf_counter()
        await svc.enrich_issues(issues)
        secs = time.perf_counter() - t0
        deck_calls = calls[n_before:]
        deck_rows.append({
            "deck": deck["name"],
            "slides": deck["slides"],
            "calls": len(deck_calls),
            "input": sum(c["input"] for c in deck_calls),
            "output": sum(c["output"] for c in deck_calls),
            "thoughts": sum(c["thoughts"] for c in deck_calls),
            "seconds": round(secs, 1),
        })
        gt_deck = gt_by_file.get(deck["name"])
        for iss in issues:
            if iss.quality_note and "vision_error" in iss.quality_note:
                errors.append(iss.quality_note.split("vision_error:")[-1])
            if iss.issue_type == "formula_bitmap" and iss.draft_latex is not None:
                variants = formula_variants(iss, gt_deck)
                expected = expected_for(variants)
                formula_rows.append({
                    "deck": deck["name"],
                    "variant": "+".join(variants) or None,
                    "latex": iss.draft_latex,
                    "correct": latex_matches(iss.draft_latex, expected) if expected else None,
                })
            elif iss.draft_alt_text or iss.region_meta.get("figure_kind"):
                alt_rows.append({
                    "deck": deck["name"],
                    "issue_type": iss.issue_type,
                    "figure_kind": iss.region_meta.get("figure_kind"),
                    "alt_text": iss.draft_alt_text,
                    "words": len((iss.draft_alt_text or "").split()),
                })

    svc.cache = VisionCache(cache_dir / "charts_and_retries")
    chart_rows = []
    for spec in CHARTS:
        png = draw_chart(spec)
        uri = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
        try:
            table, _ = await svc.extract_chart_table(uri, hashlib.sha256(png).hexdigest(), spec["title"])
            chart_rows.append({"chart": spec["id"], **score_chart(table, spec), "rows": table.get("rows")})
        except Exception as exc:  # noqa: BLE001
            errors.append(f"chart:{type(exc).__name__}")
            chart_rows.append({"chart": spec["id"], "error": type(exc).__name__})

    retry_rows = []
    for case in RETRY_CASES:
        try:
            fixed, manual, _ = await svc.retry_formula_latex(case["failed"], "Temml: unexpected end of input", None, "")
        except Exception as exc:  # noqa: BLE001
            errors.append(f"retry:{type(exc).__name__}")
            fixed, manual = "", True
        retry_rows.append({
            "failed": case["failed"], "fixed": fixed, "needs_manual_edit": manual,
            "matches_expected": latex_matches(fixed, case["expected"]),
        })

    valid = temml_valid([r["latex"] for r in formula_rows] + [r["fixed"] for r in retry_rows])
    if valid is not None:
        for r, ok in zip(formula_rows + retry_rows, valid):
            r["temml_valid"] = ok

    by_task: Dict[str, Dict[str, Any]] = {}
    for c in calls:
        t = by_task.setdefault(c["task"], {"calls": 0, "input": [], "output": [], "thoughts": []})
        t["calls"] += 1
        for k in ("input", "output", "thoughts"):
            t[k].append(c[k])
    task_summary = {
        task: {
            "calls": v["calls"],
            "mean_input": round(mean(v["input"]), 1),
            "mean_output": round(mean(v["output"]), 1),
            "mean_thoughts": round(mean(v["thoughts"]), 1),
            "max_thoughts": max(v["thoughts"]),
        }
        for task, v in sorted(by_task.items())
    }

    def cost(inp: float, out: float, price: Dict[str, Any]) -> float:
        return inp / 1e6 * price["input"] + out / 1e6 * price["output"]

    prices = PRICES.get(model, [])
    for task, s in task_summary.items():
        s["usd_per_call"] = {
            p["period"]: round(cost(s["mean_input"], s["mean_output"] + s["mean_thoughts"], p), 6) for p in prices
        }
    for row in deck_rows:
        row["usd"] = {p["period"]: round(cost(row["input"], row["output"] + row["thoughts"], p), 5) for p in prices}

    known = [r for r in formula_rows if r["correct"] is not None]
    total_mismatch = sum(1 for c in calls if c["total"] and c["total"] != c["input"] + c["output"] + c["thoughts"])
    return {
        "model": model,
        "thinking_level": level,
        "calls": len(calls),
        "tokens": {
            "input": sum(c["input"] for c in calls),
            "output": sum(c["output"] for c in calls),
            "thoughts": sum(c["thoughts"] for c in calls),
        },
        "calls_where_total_differs_from_sum": total_mismatch,
        "latency_seconds": {
            "p50": round(median(latencies), 2) if latencies else None,
            "p90": round(pctl(latencies, 0.9), 2) if latencies else None,
            "max": round(max(latencies), 2) if latencies else None,
        },
        "errors": errors,
        "by_task": task_summary,
        "decks": deck_rows,
        "quality": {
            "formula_latex_correct": f"{sum(r['correct'] for r in known)}/{len(known)}",
            "formula_temml_valid": f"{sum(1 for r in formula_rows if r.get('temml_valid'))}/{len(formula_rows)}",
            "retry_matches_expected": f"{sum(r['matches_expected'] for r in retry_rows)}/{len(retry_rows)}",
            "retry_temml_valid": f"{sum(1 for r in retry_rows if r.get('temml_valid'))}/{len(retry_rows)}",
            "charts": chart_rows,
            "alt_text_mean_words": round(mean(r["words"] for r in alt_rows if r["words"]), 1) if any(r["words"] for r in alt_rows) else None,
        },
        "drafts": {"formulas": formula_rows, "alt_text": alt_rows, "retries": retry_rows},
    }


# ---------------------------------------------------------------- report

def to_markdown(results: List[Dict[str, Any]], decks: List[Dict[str, Any]]) -> str:
    out = [
        "# Gemini Vision cost: live measurement on synthetic inputs",
        "",
        f"Generated by `measure_tokens.py` on {date.today().isoformat()}. Every call is a live, billed "
        "Gemini API call through the worker's own Vision code (same prompts, crops, temperature 0.1); "
        "each deck starts with an empty cache, as a first upload would. Inputs are synthetic only: "
        f"{len(decks)} decks ({', '.join(d['name'] for d in decks)}), 3 charts with known values, "
        "5 broken LaTeX strings with a known repair.",
        "",
        "Prices: Gemini API paid tier, USD per 1M tokens, output includes thinking tokens "
        "([pricing](https://ai.google.dev/gemini-api/docs/pricing), read 2026-12-17). "
        "gemini-3.8-flash: $0.75 in / $3.75 out until 2026-12-31, $1.50 / $7.50 from 2027-01-01. "
        "gemini-3.5-flash-lite: $0.30 / $2.50.",
        "",
        "## Per configuration",
        "",
        "| Model | Thinking | Calls | Input tok | Output tok | Thinking tok | Thinking share of billed output | p50 / p90 latency (s) | Errors |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- | ---: |",
    ]
    for r in results:
        t = r["tokens"]
        share = t["thoughts"] / max(1, t["output"] + t["thoughts"])
        out.append(
            f"| {r['model']} | {r['thinking_level']} | {r['calls']} | {t['input']:,} | {t['output']:,} | "
            f"{t['thoughts']:,} | {share:.0%} | {r['latency_seconds']['p50']} / {r['latency_seconds']['p90']} | {len(r['errors'])} |"
        )
    out += ["", "## Cost per call by task (USD)", "",
            "| Model | Thinking | Task | Calls | Mean in | Mean out | Mean thinking | USD per call |",
            "| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |"]
    for r in results:
        for task, s in r["by_task"].items():
            usd = "; ".join(f"{v:.5f} ({k})" for k, v in s["usd_per_call"].items())
            out.append(f"| {r['model']} | {r['thinking_level']} | {task} | {s['calls']} | {s['mean_input']:.0f} | "
                       f"{s['mean_output']:.0f} | {s['mean_thoughts']:.0f} | {usd} |")
    out += ["", "## Cost per synthetic deck (USD)", "",
            "| Model | Thinking | Deck | Slides | Calls | USD |", "| :--- | :--- | :--- | ---: | ---: | :--- |"]
    for r in results:
        for d in r["decks"]:
            usd = "; ".join(f"{v:.4f} ({k})" for k, v in d["usd"].items())
            out.append(f"| {r['model']} | {r['thinking_level']} | {d['deck']} | {d['slides']} | {d['calls']} | {usd} |")
    out += ["", "## Quality on the same inputs", "",
            "| Model | Thinking | Formula LaTeX correct | Formula Temml-valid | Retry repaired as expected | Retry Temml-valid | Chart categories found | Chart mean abs error | Alt text mean words |",
            "| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |"]
    for r in results:
        q = r["quality"]
        charts = [c for c in q["charts"] if "error" not in c]
        found = f"{sum(c['categories_found'] for c in charts)}/{sum(c['categories_total'] for c in q['charts'])}"
        errs = [c["mean_abs_pct_error"] for c in charts if c["mean_abs_pct_error"] is not None]
        err = f"{mean(errs):.1f}%" if errs else "n/a"
        out.append(f"| {r['model']} | {r['thinking_level']} | {q['formula_latex_correct']} | {q['formula_temml_valid']} | "
                   f"{q['retry_matches_expected']} | {q['retry_temml_valid']} | {found} | {err} | {q['alt_text_mean_words']} |")
    out += ["", "Formula correctness compares the draft with the known LaTeX after removing spacing, sizing "
            "commands and braces. Chart error is the mean of |extracted - true| / true over the categories found. "
            "Every draft is in `token_results.json` (`drafts`) for a person to read."]
    return "\n".join(out) + "\n"


def rescore(path: Path) -> Dict[str, Any]:
    """Recomputes formula and retry correctness from the stored drafts (no Gemini calls)."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    expected_retry = {c["failed"]: c["expected"] for c in RETRY_CASES}
    for res in payload["results"]:
        formulas = res["drafts"]["formulas"]
        for f in formulas:
            exp = expected_for(f["variant"].split("+")) if f.get("variant") else None
            f["correct"] = latex_matches(f["latex"], exp) if exp else None
        for r in res["drafts"]["retries"]:
            r["matches_expected"] = latex_matches(r["fixed"], expected_retry[r["failed"]])
        known = [f for f in formulas if f["correct"] is not None]
        res["quality"]["formula_latex_correct"] = f"{sum(f['correct'] for f in known)}/{len(known)}"
        res["quality"]["retry_matches_expected"] = (
            f"{sum(r['matches_expected'] for r in res['drafts']['retries'])}/{len(res['drafts']['retries'])}"
        )
    return payload


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rescore", action="store_true", help="Re-score the stored drafts in --out; no API calls")
    ap.add_argument("--configs", nargs="+", default=DEFAULT_CONFIGS, help="model:thinking_level (default = model default)")
    ap.add_argument("--out", default=str(HERE / "token_results.json"))
    ap.add_argument("--md", default=str(HERE / "RESULTS.md"))
    args = ap.parse_args()

    if args.rescore:
        payload = rescore(Path(args.out))
        Path(args.out).write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        Path(args.md).write_text(to_markdown(payload["results"], payload["inputs"]["decks"]), encoding="utf-8")
        print(f"Re-scored {args.out}")
        return

    with tempfile.TemporaryDirectory() as tmp_s:
        tmp = Path(tmp_s)
        decks, gt_by_file = load_decks(tmp)
        results = []
        for i, spec in enumerate(args.configs):
            model, _, level = spec.partition(":")
            level = level or "default"
            print(f"[{i + 1}/{len(args.configs)}] {model} thinking={level} ...", flush=True)
            res = asyncio.run(run_config(model, level, decks, gt_by_file, tmp / f"cache_{i}"))
            print(f"    calls={res['calls']} tokens={res['tokens']} errors={len(res['errors'])} quality={ {k: v for k, v in res['quality'].items() if k != 'charts'} }", flush=True)
            results.append(res)

    payload = {
        "generated": date.today().isoformat(),
        "inputs": {
            "decks": [{"name": d["name"], "slides": d["slides"]} for d in decks],
            "charts": [{k: v for k, v in c.items()} for c in CHARTS],
            "retry_cases": len(RETRY_CASES),
        },
        "prices_usd_per_million": PRICES,
        "results": results,
    }
    Path(args.out).write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    Path(args.md).write_text(to_markdown(results, decks), encoding="utf-8")
    print(f"Wrote {args.out} and {args.md}")


if __name__ == "__main__":
    main()
