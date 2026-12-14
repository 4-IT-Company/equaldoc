"""Accuracy tests for the document-first PDF parser (FINAL_READINESS Section B)."""

import io

import pymupdf
from PIL import Image, ImageDraw

from parsers.pdf_parser import inspect_pdf


def _pdf(build) -> bytes:
    doc = pymupdf.open()
    build(doc)
    data = doc.tobytes()
    doc.close()
    return data


def _png(draw_fn, size=(1600, 900), color=(247, 245, 240)) -> bytes:
    img = Image.new("RGB", size, color)
    draw_fn(ImageDraw.Draw(img))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_prose_with_math_symbols_is_not_a_formula():
    def build(doc):
        p = doc.new_page(width=960, height=540)
        p.insert_text((40, 60), "AI Metrics and Targets", fontsize=24)
        # htmlbox embeds a font that has the glyphs (base-14 Helvetica cannot encode U+2264).
        p.insert_htmlbox(
            pymupdf.Rect(40, 120, 900, 150),
            '<p style="font-size:13px;">The forecast model must reach MAPE &#x2264; 8% before the pilot is accepted.</p>',
        )
        p.insert_htmlbox(
            pymupdf.Rect(40, 170, 900, 200),
            '<p style="font-size:13px;">Yield moves around &#xB1;7,2% depending on the bond market.</p>',
        )

    res = inspect_pdf(_pdf(build), "prose")
    assert res.stats.bitmap_formulas == 0
    assert not [i for i in res.issues if i.issue_type == "formula_bitmap"]
    paras = [b.text for b in res.slides[0].blocks if b.block_type == "paragraph"]
    assert any("≤ 8%" in (t or "") for t in paras)
    assert res.stats.diagnostics is not None and res.stats.diagnostics.corrupted == 0


def test_fraction_fragments_merge_into_one_crop():
    def build(doc):
        p = doc.new_page(width=600, height=400)
        p.insert_text((40, 50), "Quadratic Formula", fontsize=20)
        p.insert_text((60, 214), "f(x) =", fontsize=14)
        p.insert_text((98, 200), "a + b", fontsize=14)
        p.draw_line((96, 206), (134, 206), width=0.8)
        p.insert_text((106, 224), "2c", fontsize=14)

    res = inspect_pdf(_pdf(build), "frac")
    formulas = [i for i in res.issues if i.issue_type == "formula_bitmap"]
    assert len(formulas) == 1
    meta = formulas[0].region_meta
    assert meta["merged_blocks"] >= 2
    assert 14.0 <= meta["crop_padding_pt"] <= 16.0
    assert formulas[0].diagnostic_status == "needs_fix"


def test_ruled_table_becomes_table_block():
    def build(doc):
        p = doc.new_page(width=700, height=400)
        p.insert_text((40, 50), "Model Accuracy Targets", fontsize=20)
        cols = [40, 240, 400, 560]
        data = [["Use case", "Model", "Target"], ["Solar forecast", "LSTM", "MAPE 8%"], ["Load forecast", "XGBoost", "MAPE 5%"]]
        for r, row in enumerate(data):
            y = 90 + r * 30
            for c, cell in enumerate(row):
                p.insert_text((cols[c] + 6, y + 20), cell, fontsize=12)
        for r in range(len(data) + 1):
            p.draw_line((cols[0], 90 + r * 30), (cols[-1], 90 + r * 30), width=0.8)
        for x in cols:
            p.draw_line((x, 90), (x, 90 + len(data) * 30), width=0.8)

    res = inspect_pdf(_pdf(build), "table")
    tables = [b for b in res.slides[0].blocks if b.block_type == "table"]
    assert len(tables) == 1
    assert tables[0].headers == ["Use case", "Model", "Target"]
    assert tables[0].rows[0] == ["Solar forecast", "LSTM", "MAPE 8%"]
    assert not [i for i in res.issues if i.issue_type == "formula_bitmap"]
    assert not [b for b in res.slides[0].blocks if b.block_type == "paragraph" and "LSTM" in (b.text or "")]


def test_full_page_render_behind_text_is_decorative():
    bg = _png(lambda d: d.rectangle((0, 0, 1600, 60), fill=(11, 93, 107)))

    def build(doc):
        p = doc.new_page(width=960, height=540)
        p.insert_image(p.rect, stream=bg)
        p.insert_text((40, 80), "Energy System Overview", fontsize=22)
        p.insert_text((40, 140), "Solar, biogas and transition gas serve every tenant on one grid.", fontsize=13)

    res = inspect_pdf(_pdf(build), "bg")
    assert res.stats.decorative_images == 1
    assert res.stats.missing_alt == 0
    imgs = [b for b in res.slides[0].blocks if b.block_type == "image"]
    assert imgs and imgs[0].is_decorative


def test_figure_region_found_inside_ocr_page_render():
    def draw(d):
        for k in range(4):
            x = 120 + k * 340
            d.rectangle((x, 260, x + 260, 560), outline=(30, 60, 160), width=6, fill=(225, 235, 250))
            for j in range(4):
                d.rectangle((x + 30, 290 + j * 65, x + 230, 330 + j * 65), outline=(20, 20, 20), width=3)
            if k < 3:
                d.line((x + 260, 410, x + 340, 410), fill=(0, 0, 0), width=6)

    render = _png(draw)

    def build(doc):
        p = doc.new_page(width=960, height=540)
        p.insert_image(p.rect, stream=render)
        p.insert_text((40, 60), "Architecture: data flows from sensors to action", fontsize=20, render_mode=3)
        p.insert_text((40, 420), "Every record carries sensor metadata, units, time and location.", fontsize=12, render_mode=3)

    res = inspect_pdf(_pdf(build), "ocr-figure")
    figs = [i for i in res.issues if i.region_meta.get("source") == "figure_region_in_page_render"]
    assert len(figs) == 1
    x0, y0, x1, y1 = figs[0].region_meta["bbox"]
    assert y0 >= 100 and y1 <= 400 and (x1 - x0) > 500
    assert figs[0].crop_image_base64.startswith("data:image/png;base64,")
    assert res.stats.decorative_images == 1


def test_stat_callout_is_not_picked_as_title():
    def build(doc):
        p = doc.new_page(width=960, height=540)
        p.insert_text((40, 40), "Energy System: solar and biogas share one grid", fontsize=18)
        p.insert_text((640, 120), "5,02 juta t CO2e", fontsize=34)

    res = inspect_pdf(_pdf(build), "title")
    assert res.slides[0].title_candidate == "Energy System: solar and biogas share one grid"


def test_diagnostic_counts_and_readiness():
    def build(doc):
        p1 = doc.new_page(width=612, height=792)
        p1.insert_text((50, 70), "Integral Calculus Lecture", fontsize=20)
        p1.insert_htmlbox(
            pymupdf.Rect(50, 165, 500, 215),
            '<p style="font-size:14px;">L = L1 + L2 = &#x0DB1; 0 1 3x dx = 19/6</p>',
        )
        p2 = doc.new_page(width=612, height=792)
        p2.insert_image(pymupdf.Rect(20, 20, 592, 772), stream=_png(lambda d: None, (600, 760), (220, 220, 220)))

    res = inspect_pdf(_pdf(build), "diag")
    d = res.stats.diagnostics
    assert d.corrupted == 2  # U+0DB1 formula + scanned page
    assert d.needs_fix >= 3  # 2 missing titles + scan image alt
    statuses = {i.issue_type: i.diagnostic_status for i in res.issues}
    assert statuses["formula_bitmap"] == "corrupted"
    assert statuses["image_only_slide"] == "corrupted"
    total = d.corrupted + d.needs_fix + d.clean
    assert res.readiness_score_initial == round(d.clean / total * 100, 1)
