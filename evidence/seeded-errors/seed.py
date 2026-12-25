"""
Seeded-error reviewer test: uploads the synthetic sample deck and plants 5 mistakes in its 11 equation drafts.

    python seed.py --base https://equaldoc.vercel.app --deck ../../apps/web/samples/synthetic_stem_demo.pptx

Prints the review link. The answer key goes to answer_key.json (git-ignored); keep it from the reviewer.
"""

from __future__ import annotations

import argparse
import json
import uuid
from pathlib import Path

import requests

# (kind of mistake, text in the correct draft, planted text)
ERRORS = [
    ("wrong upper limit", r"\int_{1}^{2}", r"\int_{1}^{3}"),
    ("minus became plus", r"\left( x-\mu \right)", r"\left( x+\mu \right)"),
    ("lost exponent", r"\left( 2x \right)^{2}", r"\left( 2x \right)"),
    ("swapped fraction", r"\frac{1+k \phi (n)}{e}", r"\frac{e}{1+k \phi (n)}"),
    ("wrong index", r"a_{21}", r"a_{12}"),
]
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--deck", required=True)
    args = ap.parse_args()
    s, base = requests.Session(), args.base.rstrip("/")

    def post(path: str, body: dict) -> dict:
        r = s.post(base + path, json=body, timeout=120)
        r.raise_for_status()
        return r.json()

    post("/api/auth/demo-login", {"role": "assistant"})
    courses = s.get(base + "/api/workspace", timeout=60).json()["state"]["customCourses"]
    course = next(c["id"] for c in courses if c["courseCode"] == "MA1201")
    data, doc, name = Path(args.deck).read_bytes(), str(uuid.uuid4()), "reviewer_test.pptx"
    up = post("/api/documents/upload-url", {"courseId": course, "documentId": doc, "fileName": name, "fileSize": len(data)})
    requests.put(up["signedUrl"], data=data, headers={"content-type": PPTX}, timeout=120).raise_for_status()
    res = post("/api/documents/inspect", {"courseId": course, "documentId": up["documentId"], "storagePath": up["storagePath"],
                                          "fileName": name, "title": "Reviewer Test"})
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
