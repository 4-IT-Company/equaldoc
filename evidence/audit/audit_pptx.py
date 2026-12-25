"""
Totals-only accessibility audit of a folder of PowerPoint lecture decks.

The decks are private course material and are never committed. This script stores totals only:
no file names, slide text or images.

    python audit_pptx.py --src "path/to/materials" [--out audit_results.json]

What is counted (slides in the deck's own slide list, `mc:Fallback` copies skipped):
- image without alt text: a `p:pic` whose `descr` is empty and which is not marked decorative
- slide without a title: no title placeholder (`title` or `ctrTitle`) that contains text
- equation: an `m:oMath` element (native Office math)
"""

from __future__ import annotations

import argparse
import json
import posixpath
import zipfile
from pathlib import Path
from typing import Dict, Iterator

from lxml import etree

P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
M = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
FALLBACK = "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback"
DECORATIVE = "{http://schemas.microsoft.com/office/drawing/2017/decorative}decorative"


def walk(node: etree._Element) -> Iterator[etree._Element]:
    """Yield every element, skipping compatibility copies that repeat the same content."""
    if node.tag == FALLBACK:
        return
    yield node
    for child in node:
        yield from walk(child)


def slide_paths(z: zipfile.ZipFile) -> Iterator[str]:
    rels = etree.fromstring(z.read("ppt/_rels/presentation.xml.rels"))
    target = {r.get("Id"): r.get("Target") for r in rels}
    for s in etree.fromstring(z.read("ppt/presentation.xml")).iter(P + "sldId"):
        t = target[s.get(R + "id")]
        yield t.lstrip("/") if t.startswith("/") else posixpath.normpath("ppt/" + t)


def audit_slide(root: etree._Element) -> Dict[str, int]:
    images = missing = equations = 0
    titled = False
    for el in walk(root):
        if el.tag == P + "pic":
            images += 1
            props = el.find(f"{P}nvPicPr/{P}cNvPr")
            decorative = props is not None and any(d.get("val") in ("1", "true") for d in props.iter(DECORATIVE))
            if not decorative and not (props is not None and (props.get("descr") or "").strip()):
                missing += 1
        elif el.tag == M + "oMath":
            equations += 1
        elif el.tag == P + "sp" and not titled:
            ph = el.find(f"{P}nvSpPr/{P}nvPr/{P}ph")
            if ph is not None and ph.get("type") in ("title", "ctrTitle"):
                titled = any((t.text or "").strip() for t in el.iter(A + "t", M + "t"))
    return {"slides": 1, "slides_without_title": int(not titled), "images": images,
            "images_without_alt": missing, "slides_with_images_without_alt": int(missing > 0),
            "equations": equations}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", default=str(Path(__file__).with_name("audit_results.json")))
    args = ap.parse_args()

    total: Dict[str, int] = {}
    decks = with_equations = with_missing_alt = 0
    for path in sorted(Path(args.src).rglob("*.pptx")):
        deck: Dict[str, int] = {}
        with zipfile.ZipFile(path) as z:
            for name in slide_paths(z):
                for k, v in audit_slide(etree.fromstring(z.read(name))).items():
                    deck[k] = deck.get(k, 0) + v
        decks += 1
        with_equations += deck.get("equations", 0) > 0
        with_missing_alt += deck.get("images_without_alt", 0) > 0
        for k, v in deck.items():
            total[k] = total.get(k, 0) + v

    result = {
        "decks": decks, **total,
        "decks_with_equations": with_equations,
        "decks_with_images_without_alt": with_missing_alt,
        "percent_images_without_alt": round(100 * total["images_without_alt"] / total["images"], 1),
        "percent_slides_without_title": round(100 * total["slides_without_title"] / total["slides"], 1),
    }
    Path(args.out).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
