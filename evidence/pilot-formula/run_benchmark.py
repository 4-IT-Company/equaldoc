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


def _retry_service(provider: str):
    """VisionService used for the 1x self-correction retry (mock = offline, deterministic)."""
    from config import Settings, settings as env_settings
    from services.vision import VisionService

    if provider == "gemini":
        return VisionService(env_settings)
    return VisionService(Settings(vision_provider="mock", gemini_api_key="",
                                  vision_cache_dir=str(BASE_DIR / ".bench_cache")))


def with_retry(items: list[dict], provider: str) -> dict:
    """
    Mirror of /api/documents/inspect (ADR-002): Temml attempt 1, then for each
    failure one /worker/retry-formula self-correction and Temml attempt 2.
    """
    import asyncio

    first = verify_with_temml(items)
    failed_ids = {f["id"]: f for f in first["failures"]}
    retried: list[dict] = []
    if failed_ids:
        svc = _retry_service(provider)

        async def fix_all():
            out = []
            for it in items:
                if it["id"] in failed_ids:
                    fixed, _manual, _note = await svc.retry_formula_latex(
                        failed_latex=it["latex"], temml_error=failed_ids[it["id"]]["error"]
                    )
                    out.append({**it, "latex": fixed})
            return out

        retried = asyncio.run(fix_all())
    second = verify_with_temml(retried) if retried else {"passed": 0, "failures": []}
    total = first["total"]
    post = first["passed"] + second["passed"]
    return {
        "total": total,
        "first_attempt_pass": first["passed"],
        "first_attempt_rate": round(100.0 * first["passed"] / total, 2) if total else 100.0,
        "retried": len(retried),
        "post_retry_pass": post,
        "post_retry_rate": round(100.0 * post / total, 2) if total else 100.0,
        "retry_provider": provider if retried else None,
        "remaining_failures": [{"id": f["id"], "error": f["error"]} for f in second["failures"]],
        # kept for older readers of this file
        "passed": post, "pass_rate": round(100.0 * post / total, 2) if total else 100.0,
    }


# Typical mistakes in LLM/vision LaTeX drafts (see vision.py _sanitize_latex_str and retry prompt).
def _inject_error(latex: str, k: int) -> str:
    kind = k % 4
    if kind == 0:
        return latex + "{"                      # unbalanced brace
    if kind == 1:
        return latex.rstrip("}") if latex.endswith("}") else "}" + latex  # missing / stray brace
    if kind == 2:
        return latex + r" \right)"             # unmatched \right
    return latex.replace("\\", "", 1) + r" \frac{1}"  # dropped backslash + incomplete \frac


def run_synthetic_benchmark(retry_provider: str = "mock", inject_errors: bool = False) -> dict:
    bench_path = BASE_DIR / "benchmark_50_equations.json"
    eqs = json.loads(bench_path.read_text(encoding="utf-8"))
    temml_inputs = []
    for eq in eqs:
        node = etree.fromstring(eq["omml_xml"].encode("utf-8"))
        latex = omml_to_latex(node)
        temml_inputs.append({"id": eq["id"], "latex": latex, "displayMode": True})

    report = with_retry(temml_inputs, retry_provider)
    print(
        f"[Synthetic N={report['total']}] Temml 1st attempt: {report['first_attempt_pass']}/{report['total']} "
        f"({report['first_attempt_rate']}%), post-retry: {report['post_retry_pass']}/{report['total']} "
        f"({report['post_retry_rate']}%)"
    )
    for fail in report["remaining_failures"]:
        print(f"  FAIL {fail['id']}: {fail['error']}")

    if inject_errors:
        broken = [{**it, "id": f"{it['id']}-err{k % 4}", "latex": _inject_error(it["latex"], k)}
                  for k, it in enumerate(temml_inputs)]
        inj = with_retry(broken, retry_provider)
        print(
            f"[Injected LLM-style errors N={inj['total']}, retry={retry_provider}] 1st attempt: "
            f"{inj['first_attempt_pass']}/{inj['total']} ({inj['first_attempt_rate']}%), post-retry: "
            f"{inj['post_retry_pass']}/{inj['total']} ({inj['post_retry_rate']}%)"
        )
        report["injected_error_stress"] = inj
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
    parser.add_argument(
        "--retry-provider",
        choices=["mock", "gemini"],
        default="mock",
        help="Self-correction used for Temml failures: mock (offline brace fixer) or gemini (uses apps/worker/.env)",
    )
    parser.add_argument(
        "--inject-errors",
        action="store_true",
        help="Also stress the retry loop with typical LLM LaTeX mistakes injected into every equation",
    )
    args = parser.parse_args()

    synth_report = run_synthetic_benchmark(args.retry_provider, args.inject_errors)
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
