"""
Seeded-error reviewer test: uploads the synthetic sample deck and plants 5 mistakes in its 11 equation drafts.

    python seed.py

Needs the offline copy and the worker running (see README.md). It refuses any address that is not on this computer.
Run it once per reviewer: each run adds a fresh deck and prints its review link.
The answer key goes to answer_key.json (git-ignored); keep it from the reviewer.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

import requests

# (kind of mistake, text in the correct draft, planted text)
ERRORS = [
    ("wrong upper limit", r"\int_{1}^{2}", r"\int_{1}^{3}"),
    ("minus became plus", r"\left( x-\mu \right)", r"\left( x+\mu \right)"),
    ("lost exponent", r"\left( 2x \right)^{2}", r"\left( 2x \right)"),
    ("swapped fraction", r"\frac{1+k \phi (n)}{e}", r"\frac{e}{1+k \phi (n)}"),
    ("wrong index", r"a_{21}", r"a_{12}"),
]
DECK = Path(__file__).resolve().parents[2] / "apps/web/samples/synthetic_stem_demo.pptx"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:3000")
    args = ap.parse_args()
    if urlparse(args.base).hostname not in ("localhost", "127.0.0.1"):
        raise SystemExit("Refusing: planted mistakes must stay on this computer, not on a site students or judges open.")
    s, base = requests.Session(), args.base.rstrip("/")

    def post(path: str, body: dict) -> dict:
        r = s.post(base + path, json=body, timeout=120)
        r.raise_for_status()
        return r.json()

    post("/api/auth/demo-login", {"role": "assistant"})
    if s.get(base + "/api/health", timeout=60).json()["supabaseConfigured"]:
        raise SystemExit("Refusing: this copy is connected to the live database. Start it offline (see README.md).")

    def courses() -> list:
        return s.get(base + "/api/workspace", timeout=60).json()["state"]["customCourses"]

    if not any(c["courseCode"] == "MA1201" for c in courses()):
        post("/api/workspace/demo", {})
    course = next(c["id"] for c in courses() if c["courseCode"] == "MA1201")
    r = s.post(base + "/api/documents/inspect", timeout=300, data={"courseId": course, "title": "Reviewer Test"},
               files={"file": ("reviewer_test.pptx", DECK.read_bytes(), PPTX)})
    r.raise_for_status()
    res = r.json()
    formulas = [i for i in res["items"] if i["issueType"].startswith("formula")]
    key = []
    for kind, good, bad in ERRORS:
        item = next(i for i in formulas if good in i["latexOrText"])
        post("/api/workspace", {"type": "update_inspection_item", "courseId": course, "docId": res["document"]["id"], "itemId": item["id"],
                                "patch": {"latexOrText": item["latexOrText"].replace(good, bad, 1), "status": "pending_review"}})
        key.append({"slide": item["slideNumber"], "mistake": kind, "correct": item["latexOrText"]})
    Path(__file__).with_name("answer_key.json").write_text(json.dumps(key, indent=2), encoding="utf-8")
    print(f"{len(formulas)} equations, {len(key)} planted mistakes")
    print(f"{base}/courses/{course}/documents/{res['document']['id']}/review")


if __name__ == "__main__":
    main()
