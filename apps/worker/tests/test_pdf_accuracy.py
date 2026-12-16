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
    # 20 pt title over 14 pt body is trusted (clean); the scan needs no separate title/alt issues.
    assert d.needs_fix == 0
    assert d.clean >= 1
    assert not [i for i in res.issues if i.issue_type in ("missing_title", "missing_alt")]
    statuses = {i.issue_type: i.diagnostic_status for i in res.issues}
    assert statuses["formula_bitmap"] == "corrupted"
    assert statuses["image_only_slide"] == "corrupted"
    # Web definition: 1 formula + 1 image + 2 page titles = 4 checks; only page 1's title passes.
    assert res.readiness_score_initial == 25.0


def test_word_style_equations_and_code():
    """Italic display equations with words are formulas; code listings and equation-like titles are not."""
    def build(doc):
        p = doc.new_page(width=612, height=792)
        p.insert_text((60, 90), "Encoding the dataset into qubits", fontsize=12)
        p.insert_text((200, 140), "P(semua benar) = (1-p)^N", fontsize=12, fontname="Times-Italic")
        p.insert_text((180, 200), "overlap = amplitudo zero state setelah U(x)", fontsize=12, fontname="Times-Italic")
        p.insert_text((70, 260), "qc = QuantumCircuit(3); qc.ry(2*x, 0)", fontsize=9, fontname="Courier")
        # A ruled table right under an equation: its rules are not fraction bars.
        p.insert_text((200, 320), "K = K(x, y)", fontsize=12, fontname="Times-Italic")
        p.draw_line((60, 330), (550, 330), width=0.8)
        p.insert_text((70, 346), "Training", fontsize=10)
        p.insert_text((300, 346), "m x m", fontsize=10)

    res = inspect_pdf(_pdf(build), "word")
    formulas = [i for i in res.issues if i.issue_type == "formula_bitmap"]
    previews = [i.region_meta["raw_text_preview"] for i in formulas]
    assert any("semua benar" in t for t in previews)
    assert any("overlap" in t for t in previews)
    assert not any("QuantumCircuit" in t for t in previews)
    k = [i for i in formulas if i.region_meta["raw_text_preview"].startswith("K = ")]
    assert len(k) == 1 and k[0].region_meta["bbox"][3] < 330  # crop stops above the table rule
    assert "semua" not in (res.slides[0].title_candidate or "")


def test_table_rows_and_body_font_code_are_not_formulas():
    """Real-deck regressions: upright table rows and code typed in Verdana must not become formula issues."""
    from parsers.pdf_parser import TextBlock, _math_signals, _row_cells

    # Three cells on one row with column gaps -> a table row.
    cells = [(100, 435, 130, 448), (200, 435, 300, 448), (400, 435, 487, 448)]
    assert _row_cells(cells) == 3
    # Stacked lines are not a row.
    assert _row_cells([(100, 400, 300, 412), (100, 414, 300, 426)]) == 0

    row = TextBlock(
        bbox=(100, 435, 487, 448), lines=["x⁽ʲ⁾", "Vektor data ke j", "x superskrip j"],
        text="x⁽ʲ⁾ Vektor data ke j x superskrip j", max_size=9, line_height=10, bold=False,
        math_font_chars=3, total_chars=30, italic_chars=0, row_cells=3,
    )
    assert _math_signals(row)[0] is False

    # The same cells set in italic (a typeset equation split by wide spacing) stay math.
    eq = TextBlock(
        bbox=(100, 435, 487, 448), lines=["K(x, y) = ⟨Φ(x), Φ(y)⟩", "K = Kᵀ"],
        text="K(x, y) = ⟨Φ(x), Φ(y)⟩ K = Kᵀ", max_size=12, line_height=13, bold=False,
        math_font_chars=0, total_chars=26, italic_chars=24, row_cells=2,
    )
    assert _math_signals(eq)[0] is True

    code = TextBlock(
        bbox=(67, 267, 160, 306), lines=["qnn_cnot_list = [", "    [0, 1], [1, 2], [2, 3],", "]"],
        text="qnn_cnot_list = [ [0, 1], [1, 2], [2, 3], ]", max_size=7.6, line_height=9, bold=False,
        total_chars=40,
    )
    assert _math_signals(code)[0] is False


def test_repeated_pdf_ornament_reported_once():
    """A logo stamped on every page is one 'mark decorative' issue, not one per page."""
    import io

    import pymupdf
    from PIL import Image

    from parsers.pdf_parser import inspect_pdf

    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 40, 40)).save(buf, format="PNG")
    logo = buf.getvalue()
    doc = pymupdf.open()
    for n in range(5):
        page = doc.new_page(width=720, height=405)
        page.insert_text((60, 60), f"Topic {n + 1}", fontsize=28)
        page.insert_text((60, 120), "Body text explaining the topic in a full sentence.", fontsize=14)
        page.insert_image(pymupdf.Rect(640, 20, 700, 80), stream=logo)
    res = inspect_pdf(doc.tobytes(), "logo.pdf")
    alt = [i for i in res.issues if i.issue_type == "missing_alt"]
    assert len(alt) == 1
    assert alt[0].suggested_decorative
    assert alt[0].region_meta["occurrences"] == 5
    assert alt[0].region_meta["other_slides"] == [2, 3, 4, 5]


def test_upright_equations_side_by_side_are_not_a_table_row():
    from parsers.pdf_parser import TextBlock, _is_table_row

    pair = TextBlock(
        bbox=(60, 104, 400, 125), lines=["a + b = γ", "E = mc² + p²"], text="a + b = γ E = mc² + p²",
        max_size=18, line_height=20, bold=False, math_font_chars=9, total_chars=20, row_cells=2,
    )
    assert _is_table_row(pair) is False
