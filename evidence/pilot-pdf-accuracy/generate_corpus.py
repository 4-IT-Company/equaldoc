"""
Synthetic PDF corpus with element-level ground truth for the PDF accuracy benchmark.

Each deck mixes the failure modes seen in real lecture/pitch PDFs:
- math-font formulas, superscripts without a math font, fractions split into
  numerator/bar/denominator, integrals with separate limits, multi-line systems;
- corrupted formula text layers (Sinhala U+0DB1 substituted for the integral sign);
- prose that merely contains <=, +-, x or / symbols (must stay prose);
- ruled tables whose cells contain <= (must become one table, not formulas);
- full-page decorative backgrounds behind real text;
- slide renders with an invisible OCR text layer whose diagram lives only in the image;
- scanned pages without any text layer.

Usage: python generate_corpus.py [out_dir]   (default: ./corpus)
Writes deck_<n>.pdf files and ground_truth.json.
"""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import pymupdf
from PIL import Image, ImageDraw

W, H = 960.0, 540.0
Box = Tuple[float, float, float, float]


def _png(draw_fn, size=(1920, 1080), color=(247, 245, 240)) -> bytes:
    img = Image.new("RGB", size, color)
    draw_fn(ImageDraw.Draw(img))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _text(page, x: float, y: float, s: str, size: float = 14, font: str = "helv", render_mode: int = 0) -> Box:
    page.insert_text((x, y), s, fontsize=size, fontname=font, render_mode=render_mode)
    w = pymupdf.get_text_length(s, fontname=font, fontsize=size)
    return (x, y - size, x + w, y + 0.3 * size)


def _html(page, rect: Box, html: str, size_px: int = 14) -> Box:
    page.insert_htmlbox(pymupdf.Rect(rect), f'<p style="font-size:{size_px}px;">{html}</p>')
    return rect


def _union(*boxes: Box) -> Box:
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


PROSE = [
    "The forecast model must keep MAPE &#x2264; 8% on the pilot data before the operator accepts it.",
    "Bond yields usually move around &#xB1;7,2% depending on market conditions and the fiscal outlook.",
    "Each panel measures 2 m &#xD7; 1 m and the inverter converts direct current for the local grid.",
    "Revenue is split evenly, so every partner receives total income &#xF7; number of partners each year.",
    "Recall must stay &#x2265; 0,95 because missed pollution events flow straight into the river.",
    "Capacity grows from 485 MW to 4.000 MWp, roughly eight times the national rooftop quota.",
]


class Deck:
    def __init__(self, idx: int):
        self.idx = idx
        self.doc = pymupdf.open()
        self.truth: List[Dict] = []

    def gt(self, page_no: int, kind: str, bbox: Box, **extra) -> None:
        self.truth.append({"page": page_no, "kind": kind, "bbox": [round(v, 1) for v in bbox], **extra})

    def new_page(self, title: str) -> Tuple[pymupdf.Page, int]:
        page = self.doc.new_page(width=W, height=H)
        page_no = len(self.doc)
        _text(page, 40, 50, title, size=22)
        return page, page_no

    def prose(self, page, page_no: int, y: float, k: int) -> None:
        r = (40.0, y, 900.0, y + 24)
        _html(page, r, PROSE[k % len(PROSE)], 14)
        self.gt(page_no, "prose_with_symbol", r)

    # ---- page types
    def formula_page(self, v: int) -> None:
        page, n = self.new_page(f"Lecture {v + 1}: Core equations")
        ox = 60 + 30 * v
        # math font (Symbol) formula
        self.gt(n, "formula", _text(page, ox, 120, "a + b = g", size=16, font="symb"), variant="math_font")
        # superscript without any math font
        r = (ox + 380, 100, ox + 620, 132)
        _html(page, r, "E = mc<sup>2</sup> + p<sup>2</sup>", 16)
        self.gt(n, "formula", r, variant="superscript_no_math_font")
        # fraction: lhs, numerator, bar, denominator as separate blocks
        lhs = _text(page, ox, 222, "f(x) =", size=16)
        num = _text(page, lhs[2] + 6, 208, "a + b", size=16)
        page.draw_line((lhs[2] + 4, 214), (num[2] + 4, 214), width=0.9)
        den = _text(page, lhs[2] + 12, 234, "2c", size=16)
        self.gt(n, "formula", _union(lhs, num, den), variant="fraction_split_blocks")
        self.prose(page, n, 300, v)
        self.prose(page, n, 350, v + 1)

    def integral_page(self, v: int) -> None:
        page, n = self.new_page(f"Lecture {v + 1}: Area under the curve")
        ox = 70 + 40 * v
        body = _html(page, (ox, 110, ox + 260, 140), "&#x222B; 3x dx = 3/2", 16)
        up = _text(page, ox + 8, 112, "1", size=9)
        lo = _text(page, ox + 2, 146, "0", size=9)
        self.gt(n, "formula", _union(body, up, lo), variant="integral_with_limits")
        l1 = _text(page, ox + 420, 120, "y = 2x + 1", size=16)
        l2 = _text(page, ox + 420, 142, "y = 3x - 4", size=16)
        self.gt(n, "formula", _union(l1, l2), variant="multiline_system")
        self.prose(page, n, 220, v + 2)
        self.prose(page, n, 270, v + 4)

    def corrupted_page(self, v: int) -> None:
        page, n = self.new_page(f"Lecture {v + 1}: Exported slide with broken math")
        r = (60, 110, 600, 140)
        _html(page, r, "L = L1 + L2 = &#x0DB1; 0 1 3x dx = 19/6", 16)
        self.gt(n, "corrupted_formula", r)
        self.prose(page, n, 200, v + 1)
        self.prose(page, n, 250, v + 3)

    def table_page(self, v: int) -> None:
        page, n = self.new_page(f"Model targets {v + 1}")
        cols = [40, 300, 470, 620, 900]
        rows = [
            ["Use case", "Model", "Target", "Reason"],
            ["Solar forecast", "LSTM", "MAPE &#x2264; 8%", "Battery schedule"],
            ["Load forecast", "XGBoost", "MAPE &#x2264; 5%", "Dispatch plan"],
            ["Effluent anomaly", "Random Forest", "Recall &#x2265; 0,95", "River protection"],
            ["Thermal runaway", "GRU", "Recall &#x2265; 0,98", "Gas release risk"][: 4],
        ]
        top, rh = 90.0 + 10 * v, 34.0
        for r_i, row in enumerate(rows):
            for c_i, cell in enumerate(row):
                y = top + r_i * rh
                _html(page, (cols[c_i] + 6, y + 6, cols[c_i + 1] - 4, y + rh - 2), cell, 13)
        for r_i in range(len(rows) + 1):
            page.draw_line((cols[0], top + r_i * rh), (cols[-1], top + r_i * rh), width=0.8)
        for x in cols:
            page.draw_line((x, top), (x, top + len(rows) * rh), width=0.8)
        self.gt(n, "table", (cols[0], top, cols[-1], top + len(rows) * rh), rows=len(rows) - 1, cols=4)
        self.prose(page, n, top + len(rows) * rh + 30, v + 5)

    def background_page(self, v: int) -> None:
        page = self.doc.new_page(width=W, height=H)
        n = len(self.doc)
        bg = _png(lambda d: (d.rectangle((0, 0, 1920, 90), fill=(11, 93, 107)), d.rectangle((0, 1040, 1920, 1080), fill=(11, 93, 107))))
        page.insert_image(page.rect, stream=bg)
        self.gt(n, "decorative_background", (0, 0, W, H))
        _text(page, 40, 80, f"Energy system overview {v + 1}", size=22)
        self.prose(page, n, 130, v + 2)
        self.prose(page, n, 180, v)

    def ocr_render_page(self, v: int) -> None:
        page = self.doc.new_page(width=W, height=H)
        n = len(self.doc)
        y0 = 240 + 40 * v  # in 1920x1080 image pixels (2 px per pt)

        def draw(d):
            d.rectangle((0, 0, 1920, 90), fill=(11, 93, 107))
            for k in range(4):
                x = 160 + k * 420
                d.rectangle((x, y0, x + 320, y0 + 360), outline=(30, 60, 160), width=6, fill=(225, 235, 250))
                for j in range(4):
                    d.rectangle((x + 30, y0 + 30 + j * 80, x + 290, y0 + 80 + j * 80), outline=(20, 20, 20), width=3)
                if k < 3:
                    d.line((x + 320, y0 + 180, x + 420, y0 + 180), fill=(0, 0, 0), width=6)

        page.insert_image(page.rect, stream=_png(draw))
        _text(page, 40, 70, f"Architecture {v + 1}: data flows from sensors to action", size=20, render_mode=3)
        _text(page, 40, 470, "Every record carries sensor metadata, units, time and location.", size=12, render_mode=3)
        self.gt(n, "decorative_background", (0, 0, W, H))
        self.gt(n, "figure", (80, y0 / 2, 80 + 3 * 210 + 160, (y0 + 360) / 2), variant="diagram_in_ocr_render")

    def scan_page(self, v: int) -> None:
        page = self.doc.new_page(width=W, height=H)
        n = len(self.doc)

        def draw(d):
            for k in range(12):
                d.rectangle((120, 120 + k * 70, 1700 - 90 * (k % 4), 150 + k * 70), fill=(90, 90, 90))

        page.insert_image(page.rect, stream=_png(draw, color=(235, 232, 225)))
        self.gt(n, "scanned_page", (0, 0, W, H))


def build(out_dir: Path, decks: int = 3) -> Dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {"decks": []}
    for i in range(decks):
        d = Deck(i)
        d.formula_page(i)
        d.integral_page(i)
        d.corrupted_page(i)
        d.table_page(i)
        d.background_page(i)
        d.ocr_render_page(i)
        d.background_page(i + 1)
        d.ocr_render_page((i + 1) % 3)
        d.scan_page(i)
        name = f"deck_{i + 1}.pdf"
        d.doc.save(out_dir / name)
        d.doc.close()
        manifest["decks"].append({"file": name, "elements": d.truth})
    (out_dir / "ground_truth.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser(description="Write the synthetic PDF decks and ground_truth.json.")
    ap.add_argument("out", nargs="?", default=str(Path(__file__).resolve().parent / "corpus"),
                    help="Output folder (default: ./corpus, ignored by git)")
    target = Path(ap.parse_args().out)
    m = build(target)
    kinds: Dict[str, int] = {}
    for deck in m["decks"]:
        for e in deck["elements"]:
            kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
    print(f"wrote {len(m['decks'])} decks to {target}: {kinds}")
