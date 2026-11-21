"""
Reproducible Benchmark & Real-Slide Stress Test Runner (Equadoc Fact F-18).

Evaluates:
1. N >= 50 synthetic STEM OMML equations -> omml_to_latex -> Node.js Temml compilation.
2. Optional local read-only stress test across real lecture PPTX slides (--local-slides-dir),
   reporting ONLY anonymized aggregate metrics (zero crashes, SHA-256 dedupe ratio,
   decorative heuristic count, and Temml pass rate on all extracted <m:oMath> formulas).
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path
from lxml import etree

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parents[1]
WORKER_DIR = REPO_ROOT / "apps" / "worker"
if str(WORKER_DIR) not in sys.path:
    sys.path.insert(0, str(WORKER_DIR))

from parsers.omml_to_latex import omml_to_latex  # noqa: E402
from parsers.pptx_parser import inspect_pptx  # noqa: E402


def verify_with_temml(items: list[dict]) -> dict:
    """Pipe [{id, latex, displayMode}] into verify_temml.mjs and return JSON report."""
    mjs_path = BASE_DIR / "verify_temml.mjs"
    proc = subprocess.run(
        ["node", str(mjs_path)],
        input=json.dumps(items, ensure_ascii=False),
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=str(BASE_DIR),
        check=True,
    )
    return json.loads(proc.stdout)


def run_synthetic_benchmark() -> dict:
    bench_path = BASE_DIR / "benchmark_50_equations.json"
    eqs = json.loads(bench_path.read_text(encoding="utf-8"))
    temml_inputs = []
    for eq in eqs:
        node = etree.fromstring(eq["omml_xml"].encode("utf-8"))
        latex = omml_to_latex(node)
        temml_inputs.append({"id": eq["id"], "latex": latex, "displayMode": True})

    report = verify_with_temml(temml_inputs)
    print(
        f"[Synthetic N={report['total']}] Temml Pass: {report['passed']}/{report['total']} "
        f"({report['pass_rate']}%)"
    )
    if report["failures"]:
        for fail in report["failures"]:
            print(f"  FAIL {fail['id']}: {fail['latex']} -> {fail['error']}")
    return report


def run_local_slides_stress_test(slides_dir: Path) -> dict:
    pptx_files = sorted(slides_dir.rglob("*.pptx"))
    total_files = len(pptx_files)
    crashes = []
    agg = {
        "total_decks": total_files,
        "crashes": 0,
        "total_slides": 0,
        "slides_with_issues": 0,
        "missing_titles": 0,
        "total_images": 0,
        "missing_alt": 0,
        "suggested_decorative_images": 0,
        "unique_image_hashes_sum": 0,
        "omml_formulas": 0,
        "charts_detected": 0,
        "elapsed_seconds": 0.0,
    }
    temml_inputs = []
    t0 = time.perf_counter()

    for idx, p in enumerate(pptx_files, start=1):
        try:
            res = inspect_pptx(p.read_bytes(), f"anon-deck-{idx:02d}")
            st = res.stats
            agg["total_slides"] += st.total_slides
            agg["slides_with_issues"] += st.slides_with_issues
            agg["missing_titles"] += st.missing_titles
            agg["total_images"] += st.total_images
            agg["missing_alt"] += st.missing_alt
            agg["suggested_decorative_images"] += st.suggested_decorative_images
            agg["unique_image_hashes_sum"] += st.unique_image_hashes
            agg["omml_formulas"] += st.omml_formulas
            agg["charts_detected"] += st.charts_detected

            for iss in res.issues:
                if iss.issue_type == "formula_omml":
                    temml_inputs.append(
                        {
                            "id": f"deck{idx:02d}-{iss.element_id}",
                            "latex": iss.draft_latex or "",
                            "displayMode": iss.region_meta.get("display_mode") == "block",
                        }
                    )
        except Exception as exc:
            agg["crashes"] += 1
            crashes.append({"deck_index": idx, "error": str(exc)})

    agg["elapsed_seconds"] = round(time.perf_counter() - t0, 2)
    temml_report = verify_with_temml(temml_inputs) if temml_inputs else {
        "total": 0, "passed": 0, "failed": 0, "pass_rate": 100.0, "failures": []
    }

    print(
        f"[Local Real Slides Stress Test] Decks={agg['total_decks']}, Crashes={agg['crashes']}, "
        f"Slides={agg['total_slides']}, Pics={agg['total_images']} "
        f"(UniqueHashesSum={agg['unique_image_hashes_sum']}, SuggestedDec={agg['suggested_decorative_images']}), "
        f"OMML={agg['omml_formulas']}, Elapsed={agg['elapsed_seconds']}s"
    )
    print(
        f"[Local Real Slides Temml Validation] Pass: {temml_report['passed']}/{temml_report['total']} "
        f"({temml_report['pass_rate']}%)"
    )
    if temml_report["failures"]:
        for fail in temml_report["failures"][:15]:
            print(f"  FAIL {fail['id']}: {fail['latex']} -> {fail['error']}")

    return {
        "aggregate_stats": agg,
        "crashes": crashes,
        "temml_validation": {
            "total": temml_report["total"],
            "passed": temml_report["passed"],
            "failed": temml_report["failed"],
            "pass_rate": temml_report["pass_rate"],
            "failures": [
                {"id": f["id"], "error": f["error"]} for f in temml_report["failures"]
            ],
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Equadoc Formula & Parser Benchmark")
    parser.add_argument(
        "--local-slides-dir",
        type=str,
        default=None,
        help="Optional local PPTX directory for anonymized read-only stress testing",
    )
    args = parser.parse_args()

    synth_report = run_synthetic_benchmark()
    output = {"synthetic_benchmark": synth_report}

    if args.local_slides_dir:
        slides_path = Path(args.local_slides_dir)
        if not slides_path.exists():
            print(f"Warning: local slides dir not found: {slides_path}")
        else:
            output["local_stress_test_anonymized"] = run_local_slides_stress_test(slides_path)

    out_path = BASE_DIR / "benchmark_results.json"
    out_path.write_text(json.dumps(output, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved results -> {out_path}")


if __name__ == "__main__":
    main()
