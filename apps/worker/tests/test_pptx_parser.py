"""Unit tests for OpenXML (.pptx) parser covering AST, OMML Choice/Fallback, dedupe, and heuristics."""

import io
import zipfile
from PIL import Image
from lxml import etree
from pptx import Presentation
from pptx.util import Inches, Pt

from parsers.pptx_parser import inspect_pptx


def _make_png(color: tuple[int, int, int], size: tuple[int, int] = (200, 120)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


def _inject_mc_math_into_pptx(pptx_bytes: bytes) -> bytes:
    """Inject <mc:AlternateContent> with <m:oMath> in Choice and dummy text in Fallback on Slide 1."""
    src = io.BytesIO(pptx_bytes)
    dst = io.BytesIO()
    with zipfile.ZipFile(src, "r") as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == "ppt/slides/slide1.xml":
                tree = etree.fromstring(data)
                ns = {
                    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
                    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
                }
                tx_bodies = tree.xpath(".//p:sp/p:txBody", namespaces=ns)
                # Inject into body textbox (2nd shape)
                target_body = tx_bodies[-1]
                math_p = etree.fromstring(
                    """
                    <a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                         xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
                         xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main"
                         xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
                      <a:r><a:t>Given </a:t></a:r>
                      <mc:AlternateContent>
                        <mc:Choice Requires="a14">
                          <a14:m>
                            <m:oMath>
                              <m:r><m:t>𝑎</m:t></m:r><m:r><m:t>=</m:t></m:r>
                              <m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f>
                            </m:oMath>
                          </a14:m>
                        </mc:Choice>
                        <mc:Fallback>
                          <a:r><a:t>FALLBACK_DUPLICATE_SHOULD_NOT_APPEAR</a:t></a:r>
                        </mc:Fallback>
                      </mc:AlternateContent>
                    </a:p>
                    """.encode("utf-8")
                )
                target_body.append(math_p)
                data = etree.tostring(tree, xml_declaration=True, encoding="UTF-8")
            elif item.filename == "ppt/slides/slide2.xml":
                # Mark second picture explicitly decorative via adec:decorative
                tree = etree.fromstring(data)
                ns = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main"}
                pics = tree.xpath(".//p:pic", namespaces=ns)
                if len(pics) >= 2:
                    cnv = pics[1].find("p:nvPicPr/p:cNvPr", ns)
                    ext_lst = etree.SubElement(
                        cnv,
                        "{http://schemas.openxmlformats.org/drawingml/2006/main}extLst",
                    )
                    ext = etree.SubElement(
                        ext_lst,
                        "{http://schemas.openxmlformats.org/drawingml/2006/main}ext",
                        uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}",
                    )
                    etree.SubElement(
                        ext,
                        "{http://schemas.microsoft.com/office/drawing/2017/decorative}decorative",
                        val="1",
                    )
                data = etree.tostring(tree, xml_declaration=True, encoding="UTF-8")
            zout.writestr(item, data)
    return dst.getvalue()


def test_inspect_pptx_full_features():
    prs = Presentation()
    prs.slide_width = Inches(10)
    prs.slide_height = Inches(7.5)

    bg_png = _make_png((240, 240, 240), (1280, 960))
    diag_png = _make_png((10, 80, 200), (400, 250))

    # Slide 1: Semantic Title + inline OMML (with Fallback) + repeated background
    s1 = prs.slides.add_slide(prs.slide_layouts[1])
    s1.shapes.title.text = "Calculus Basics"
    s1.placeholders[1].text = "Area under curve."
    s1.shapes.add_picture(io.BytesIO(bg_png), Inches(0), Inches(0), Inches(10), Inches(7.5))

    # Slide 2: Missing semantic title + diagram without alt + explicit decorative image + repeated bg
    s2 = prs.slides.add_slide(prs.slide_layouts[6])  # blank layout
    tb = s2.shapes.add_textbox(Inches(0.5), Inches(0.4), Inches(8), Inches(1))
    run = tb.text_frame.paragraphs[0].add_run()
    run.text = "Diagram Without Semantic Title"
    run.font.size = Pt(32)
    s2.shapes.add_picture(io.BytesIO(diag_png), Inches(1), Inches(2), Inches(4), Inches(2.5))
    s2.shapes.add_picture(io.BytesIO(diag_png), Inches(6), Inches(2), Inches(2), Inches(1.5))
    s2.shapes.add_picture(io.BytesIO(bg_png), Inches(0), Inches(0), Inches(10), Inches(7.5))

    # Slide 3: Image-only slide (no body text) + repeated bg
    s3 = prs.slides.add_slide(prs.slide_layouts[6])
    s3.shapes.add_picture(io.BytesIO(diag_png), Inches(2), Inches(2), Inches(4), Inches(2.5))
    s3.shapes.add_picture(io.BytesIO(bg_png), Inches(0), Inches(0), Inches(10), Inches(7.5))

    # Slide 4: Table + repeated bg
    s4 = prs.slides.add_slide(prs.slide_layouts[1])
    s4.shapes.title.text = "Summary Table"
    tbl_shape = s4.shapes.add_table(2, 2, Inches(1), Inches(2), Inches(6), Inches(2))
    tbl_shape.table.cell(0, 0).text = "Method"
    tbl_shape.table.cell(0, 1).text = "Accuracy"
    tbl_shape.table.cell(1, 0).text = "Equadoc"
    tbl_shape.table.cell(1, 1).text = "99%"
    s4.shapes.add_picture(io.BytesIO(bg_png), Inches(0), Inches(0), Inches(10), Inches(7.5))

    buf = io.BytesIO()
    prs.save(buf)
    raw_bytes = _inject_mc_math_into_pptx(buf.getvalue())

    result = inspect_pptx(raw_bytes, "doc-pptx-1")

    assert result.total_slides == 4
    assert result.stats.omml_formulas == 1
    assert result.stats.decorative_images == 1
    assert result.stats.missing_titles == 2  # Slide 2 and Slide 3
    assert result.stats.image_only_slides == 1  # Slide 3

    # Verify mc:Fallback was ignored
    s1_text = " ".join(b.text or "" for b in result.slides[0].blocks)
    assert "FALLBACK_DUPLICATE_SHOULD_NOT_APPEAR" not in s1_text
    assert "{{math:s1-math-1}}" in s1_text

    # Verify OMML issue metadata
    omml_issues = [i for i in result.issues if i.issue_type == "formula_omml"]
    assert len(omml_issues) == 1
    assert r"\frac{1}{2}" in (omml_issues[0].draft_latex or "")
    assert omml_issues[0].region_meta["is_inline"] is True
    assert omml_issues[0].region_meta["complexity"] == "expression"
    # Context reads as a sentence with the formula's LaTeX, never the raw marker or id
    ctx = omml_issues[0].context_text or ""
    assert "{{math:" not in ctx and "[s1-math-1]" not in ctx
    assert ctx.startswith("Given") and r"\frac{1}{2}" in ctx

    # Verify full-slide background flagged as suggested_decorative=True
    bg_issues = [
        i for i in result.issues
        if i.issue_type == "missing_alt" and i.suggested_decorative is True
    ]
    # The same background on every slide is one review item, not one per slide.
    assert len(bg_issues) == 1
    assert bg_issues[0].region_meta["occurrences"] == 4
    assert bg_issues[0].region_meta["other_slides"] == [2, 3, 4]

    # Verify table extracted in AST
    tbl_blocks = [b for b in result.slides[3].blocks if b.block_type == "table"]
    assert len(tbl_blocks) == 1
    assert tbl_blocks[0].headers == ["Method", "Accuracy"]
    assert tbl_blocks[0].rows == [["Equadoc", "99%"]]

    # Verify slide 2 title candidate picked up large font top textbox
    assert result.slides[1].title_candidate == "Diagram Without Semantic Title"


def test_corrupt_pptx_raises_value_error():
    import pytest
    with pytest.raises(ValueError, match="Invalid PPTX archive"):
        inspect_pptx(b"not-a-zip-file", "bad-doc")


def _prs_bytes(prs: Presentation) -> bytes:
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def test_two_columns_vertical_gutter_wins_over_inner_horizontal_gap():
    """Slide 5 pattern: wide vertical gutter separates left column from right card stack."""
    from pptx.enum.shapes import MSO_SHAPE

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    # Left column: heading + paragraph with a small gap between them (y 2.83..3.44)
    tb1 = s.shapes.add_textbox(Inches(0.75), Inches(1.35), Inches(7.08), Inches(1.48))
    tb1.text_frame.text = "1. Definisi dan karakteristik umum"
    tb2 = s.shapes.add_textbox(Inches(0.79), Inches(3.44), Inches(7.08), Inches(1.33))
    tb2.text_frame.text = "Definisi yang baik tidak berhenti pada kata digital."

    # Right column: 5 stacked rounded cards separated by ~1 in vertical gutter from left col
    labels = ["masalah", "manusia", "tata kelola", "teknologi", "dampak"]
    for i, lbl in enumerate(labels):
        y = 1.12 + i * 0.96
        s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(8.85), Inches(y), Inches(3.23), Inches(0.50))
        tb = s.shapes.add_textbox(Inches(8.85), Inches(y + 0.04), Inches(3.23), Inches(0.42))
        tb.text_frame.text = lbl

    res = inspect_pptx(_prs_bytes(prs), "two-col")
    all_texts = [b.text for b in res.slides[0].blocks if b.block_type in ("heading", "paragraph")]
    assert all_texts == [
        "1. Definisi dan karakteristik umum",
        "Definisi yang baik tidak berhenti pada kata digital.",
        "masalah",
        "manusia",
        "tata kelola",
        "teknologi",
        "dampak",
    ]
    assert res.slides[0].blocks[0].block_type == "heading"
    assert all(b.text != "1. Definisi dan karakteristik umum" for b in res.slides[0].blocks[1:])


def test_five_short_cards_with_right_arrows_emit_single_flow_paragraph():
    """Slide 9 pattern: five title+subtitle cards separated by rightArrows -> one flow block."""
    from pptx.enum.shapes import MSO_SHAPE

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    cards = [
        ("Masalah kota", "jelas dan relevan"),
        ("Manusia", "kebutuhan nyata"),
        ("Tata kelola", "aktor terhubung"),
        ("Teknologi", "sebagai enabler"),
        ("Dampak", "diukur dan dipelajari"),
    ]
    for i, (title, sub) in enumerate(cards):
        x = 0.44 + i * 2.60
        s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(2.54), Inches(2.23), Inches(1.83))
        t1 = s.shapes.add_textbox(Inches(x + 0.14), Inches(2.81), Inches(1.94), Inches(0.46))
        t1.text_frame.text = title
        t2 = s.shapes.add_textbox(Inches(x + 0.14), Inches(3.52), Inches(1.94), Inches(0.50))
        t2.text_frame.text = sub
        if i < len(cards) - 1:
            s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(x + 2.27), Inches(3.25), Inches(0.27), Inches(0.35))

    res = inspect_pptx(_prs_bytes(prs), "five-flow")
    para_blocks = [b for b in res.slides[0].blocks if b.block_type == "paragraph"]
    assert len(para_blocks) == 1
    assert para_blocks[0].element_id == "s1-flow1"
    assert para_blocks[0].text == (
        "Masalah kota: jelas dan relevan → "
        "Manusia: kebutuhan nyata → "
        "Tata kelola: aktor terhubung → "
        "Teknologi: sebagai enabler → "
        "Dampak: diukur dan dipelajari"
    )


def test_two_long_cards_with_labelled_arrow_keep_blocks_and_insert_arrow_block():
    """Two long cards separated by a labelled rightArrow keep their blocks with '→ label' between."""
    from pptx.enum.shapes import MSO_SHAPE

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    # Left long card (> 3 text shapes)
    s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(2.0), Inches(4.2), Inches(3.2))
    left_lines = ["Masalah perkotaan", "urbanisasi dan kepadatan", "sumber daya terbatas", "tuntutan layanan publik"]
    for i, line in enumerate(left_lines):
        tb = s.shapes.add_textbox(Inches(1.0), Inches(2.2 + i * 0.68), Inches(3.8), Inches(0.55))
        tb.text_frame.text = line

    # Labelled rightArrow in the gutter
    s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(5.4), Inches(3.1), Inches(2.4), Inches(0.7))
    lbl = s.shapes.add_textbox(Inches(5.2), Inches(4.0), Inches(2.8), Inches(0.6))
    lbl.text_frame.text = "pendekatan kota yang lebih terhubung"

    # Right long card (> 3 text shapes)
    s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(8.3), Inches(2.0), Inches(4.2), Inches(3.2))
    right_lines = ["Perkembangan ICT", "informasi lebih cepat", "koordinasi lintas sistem", "keputusan berbasis data"]
    for i, line in enumerate(right_lines):
        tb = s.shapes.add_textbox(Inches(8.5), Inches(2.2 + i * 0.68), Inches(3.8), Inches(0.55))
        tb.text_frame.text = line

    res = inspect_pptx(_prs_bytes(prs), "long-labelled")
    para_texts = [b.text for b in res.slides[0].blocks if b.block_type == "paragraph"]
    assert para_texts == [
        "Masalah perkotaan",
        "urbanisasi dan kepadatan",
        "sumber daya terbatas",
        "tuntutan layanan publik",
        "→ pendekatan kota yang lebih terhubung",
        "Perkembangan ICT",
        "informasi lebih cepat",
        "koordinasi lintas sistem",
        "keputusan berbasis data",
    ]


def test_footer_textboxes_filtered_while_lone_bottom_citation_kept():
    """Repeated footer + page number at bottom edge are dropped; lone bottom citation is kept."""
    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)

    for num in ("03", "04"):
        s = prs.slides.add_slide(prs.slide_layouts[6])
        hdr = s.shapes.add_textbox(Inches(1.0), Inches(0.6), Inches(10.0), Inches(0.8))
        r0 = hdr.text_frame.paragraphs[0].add_run()
        r0.text = f"Slide Title {num}"
        r0.font.size = Pt(28)
        body = s.shapes.add_textbox(Inches(1.0), Inches(1.8), Inches(10.0), Inches(1.5))
        body.text_frame.text = f"Main body slide {num}"
        ftr = s.shapes.add_textbox(Inches(0.67), Inches(7.09), Inches(10.4), Inches(0.25))
        r1 = ftr.text_frame.paragraphs[0].add_run()
        r1.text = "Blok B · Evolusi gagasan Smart City"
        r1.font.size = Pt(15)
        pg = s.shapes.add_textbox(Inches(12.08), Inches(7.09), Inches(0.58), Inches(0.25))
        r2 = pg.text_frame.paragraphs[0].add_run()
        r2.text = num
        r2.font.size = Pt(15)

    # Slide 3: lone bottom source citation (no digits peer, not repeated)
    s3 = prs.slides.add_slide(prs.slide_layouts[6])
    hdr3 = s3.shapes.add_textbox(Inches(1.0), Inches(0.6), Inches(10.0), Inches(0.8))
    r3h = hdr3.text_frame.paragraphs[0].add_run()
    r3h.text = "Citation Slide"
    r3h.font.size = Pt(28)
    body3 = s3.shapes.add_textbox(Inches(1.0), Inches(1.8), Inches(10.0), Inches(1.5))
    body3.text_frame.text = "Slide with citation"
    cite = s3.shapes.add_textbox(Inches(0.67), Inches(7.05), Inches(10.0), Inches(0.30))
    r3 = cite.text_frame.paragraphs[0].add_run()
    r3.text = "Sumber: BPS Indonesia 2025"
    r3.font.size = Pt(12)

    res = inspect_pptx(_prs_bytes(prs), "footers-and-cite")
    for idx in (0, 1):
        texts = [b.text for b in res.slides[idx].blocks if b.block_type == "paragraph"]
        assert all("Blok B" not in (t or "") for t in texts)
        assert all((t or "").strip() not in ("03", "04") for t in texts)
        assert len(texts) == 1

    s3_texts = [b.text for b in res.slides[2].blocks if b.block_type == "paragraph"]
    assert "Sumber: BPS Indonesia 2025" in s3_texts


def test_three_stat_cards_read_card_by_card():
    """Three side-by-side stat cards (number, label, sentence) read card-by-card, not row-by-row."""
    from pptx.enum.shapes import MSO_SHAPE

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    stats = [
        ("20 Gbps", "Kecepatan puncak", "Mendukung streaming ultra HD."),
        ("1 ms", "Latensi target", "Ideal untuk kendali real-time."),
        ("1 juta", "Kepadatan perangkat", "Skala IoT per kilometer persegi."),
    ]
    for i, (num, lbl, sent) in enumerate(stats):
        x = 0.7 + i * 4.1
        s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(2.0), Inches(3.7), Inches(3.4))
        t1 = s.shapes.add_textbox(Inches(x + 0.2), Inches(2.3), Inches(3.3), Inches(0.7))
        t1.text_frame.text = num
        t2 = s.shapes.add_textbox(Inches(x + 0.2), Inches(3.2), Inches(3.3), Inches(0.6))
        t2.text_frame.text = lbl
        t3 = s.shapes.add_textbox(Inches(x + 0.2), Inches(4.0), Inches(3.3), Inches(1.1))
        t3.text_frame.text = sent

    res = inspect_pptx(_prs_bytes(prs), "stat-cards")
    para_texts = [b.text for b in res.slides[0].blocks if b.block_type == "paragraph"]
    assert para_texts == [
        "20 Gbps",
        "Kecepatan puncak",
        "Mendukung streaming ultra HD.",
        "1 ms",
        "Latensi target",
        "Ideal untuk kendali real-time.",
        "1 juta",
        "Kepadatan perangkat",
        "Skala IoT per kilometer persegi.",
    ]


def test_multiparagraph_title_box_joined_and_not_duplicated():
    """Multi-paragraph non-placeholder title box produces full joined heading without paragraph duplicates."""
    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    tb = s.shapes.add_textbox(Inches(0.75), Inches(1.35), Inches(7.08), Inches(1.48))
    p1 = tb.text_frame.paragraphs[0].add_run()
    p1.text = "1. Definisi dan"
    p1.font.size = Pt(40)
    p2 = tb.text_frame.add_paragraph().add_run()
    p2.text = "karakteristik umum"
    p2.font.size = Pt(40)

    body = s.shapes.add_textbox(Inches(0.75), Inches(3.4), Inches(7.0), Inches(1.2))
    r_body = body.text_frame.paragraphs[0].add_run()
    r_body.text = "Definisi yang baik tidak berhenti pada kata digital."
    r_body.font.size = Pt(18)

    res = inspect_pptx(_prs_bytes(prs), "multi-para-title")
    slide = res.slides[0]
    assert slide.title_candidate == "1. Definisi dan karakteristik umum"
    assert slide.blocks[0].block_type == "heading"
    assert slide.blocks[0].text == "1. Definisi dan karakteristik umum"
    para_texts = [b.text for b in slide.blocks if b.block_type == "paragraph"]
    assert para_texts == ["Definisi yang baik tidak berhenti pada kata digital."]


def test_kicker_title_and_big_stat_card_picks_title():
    """Kicker + title in top 30% with larger stat card lower down picks the real title, not kicker or stat."""
    from pptx.enum.shapes import MSO_SHAPE

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    kicker = s.shapes.add_textbox(Inches(0.5), Inches(0.38), Inches(12.0), Inches(0.35))
    rk = kicker.text_frame.paragraphs[0].add_run()
    rk.text = "JARINGAN SELULER GENERASI KELIMA"
    rk.font.size = Pt(20)

    title = s.shapes.add_textbox(Inches(0.5), Inches(0.72), Inches(12.0), Inches(0.65))
    rt = title.text_frame.paragraphs[0].add_run()
    rt.text = "Mengenal Teknologi 5G"
    rt.font.size = Pt(32)

    s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.7), Inches(2.8), Inches(3.7), Inches(3.0))
    stat = s.shapes.add_textbox(Inches(0.9), Inches(3.05), Inches(3.3), Inches(0.8))
    rs = stat.text_frame.paragraphs[0].add_run()
    rs.text = "20 Gbps"
    rs.font.size = Pt(44)
    lbl = s.shapes.add_textbox(Inches(0.9), Inches(4.0), Inches(3.3), Inches(0.6))
    lbl.text_frame.text = "Kecepatan puncak"

    res = inspect_pptx(_prs_bytes(prs), "kicker-stat")
    slide = res.slides[0]
    assert slide.title_candidate == "Mengenal Teknologi 5G"
    assert slide.blocks[0].text == "Mengenal Teknologi 5G"
    para_texts = [b.text for b in slide.blocks if b.block_type == "paragraph"]
    assert "Mengenal Teknologi 5G" not in para_texts
    assert "JARINGAN SELULER GENERASI KELIMA" in para_texts
    assert "20 Gbps" in para_texts


def test_centered_question_slide_picks_midslide_question():
    """Slide with no top-30% text falls back to centered mid-slide question without duplicating it."""
    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    q = s.shapes.add_textbox(Inches(1.5), Inches(2.8), Inches(10.3), Inches(1.5))
    rq = q.text_frame.paragraphs[0].add_run()
    rq.text = "Apa yang dimaksud dengan Smart City?"
    rq.font.size = Pt(40)

    res = inspect_pptx(_prs_bytes(prs), "centered-q")
    slide = res.slides[0]
    assert slide.title_candidate == "Apa yang dimaksud dengan Smart City?"
    assert len(slide.blocks) == 1
    assert slide.blocks[0].block_type == "heading"
    assert slide.blocks[0].text == "Apa yang dimaksud dengan Smart City?"


def test_title_box_with_tiny_trailing_label_keeps_label_as_paragraph():
    """A trailing line in a much smaller font ('Week 9') is dropped from heading and kept as a paragraph."""
    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    tb = s.shapes.add_textbox(Inches(1.0), Inches(1.2), Inches(10.0), Inches(1.8))
    r1 = tb.text_frame.paragraphs[0].add_run()
    r1.text = "Diffie-Hellman Key Exchange and ElGamal Algorithm"
    r1.font.size = Pt(44)
    r2 = tb.text_frame.add_paragraph().add_run()
    r2.text = "Week 9"
    r2.font.size = Pt(18)

    res = inspect_pptx(_prs_bytes(prs), "tiny-week-label")
    slide = res.slides[0]
    assert slide.title_candidate == "Diffie-Hellman Key Exchange and ElGamal Algorithm"
    assert slide.blocks[0].block_type == "heading"
    assert slide.blocks[0].text == "Diffie-Hellman Key Exchange and ElGamal Algorithm"
    para_texts = [b.text for b in slide.blocks if b.block_type == "paragraph"]
    assert para_texts == ["Week 9"]


def test_long_title_shape_over_140_chars_keeps_paragraphs_and_cuts_at_word_boundary():
    """Title shape > 140 chars keeps its body paragraphs and uses first paragraph cut at word boundary."""
    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)
    s = prs.slides.add_slide(prs.slide_layouts[6])

    long_p1 = (
        "An extraordinarily comprehensive introduction to distributed municipal sensor networks "
        "and real-time urban infrastructure orchestration across multiple metropolitan districts"
    )
    assert len(long_p1) > 140
    tb = s.shapes.add_textbox(Inches(0.8), Inches(0.8), Inches(11.5), Inches(2.5))
    r1 = tb.text_frame.paragraphs[0].add_run()
    r1.text = long_p1
    r1.font.size = Pt(28)
    r2 = tb.text_frame.add_paragraph().add_run()
    r2.text = "Secondary detail paragraph."
    r2.font.size = Pt(20)

    res = inspect_pptx(_prs_bytes(prs), "long-title")
    slide = res.slides[0]
    assert slide.title_candidate is not None
    assert len(slide.title_candidate) <= 140
    assert long_p1.startswith(slide.title_candidate)
    # Cut at a word boundary (next char in source is space)
    assert long_p1[len(slide.title_candidate)] == " "
    para_texts = [b.text for b in slide.blocks if b.block_type == "paragraph"]
    assert para_texts == [long_p1, "Secondary detail paragraph."]


def test_running_header_suppressed_and_midslide_section_title_chosen():
    """Running header repeated on 3 slides at top < 15% is chrome; mid-slide section title wins."""
    prs = Presentation()
    prs.slide_width = Inches(20.0)
    prs.slide_height = Inches(11.25)

    titles = ["LLM", "RAG", "Quantum-Assisted RAG"]
    for title in titles:
        s = prs.slides.add_slide(prs.slide_layouts[6])
        hdr = s.shapes.add_textbox(Inches(9.0), Inches(0.56), Inches(9.5), Inches(0.55))
        rh = hdr.text_frame.paragraphs[0].add_run()
        rh.text = "Institut Teknologi Sepuluh Nopember"
        rh.font.size = Pt(23)

        sec = s.shapes.add_textbox(Inches(1.0), Inches(4.25), Inches(12.0), Inches(2.4))
        rs = sec.text_frame.paragraphs[0].add_run()
        rs.text = title
        rs.font.size = Pt(68)

    res = inspect_pptx(_prs_bytes(prs), "running-header-sections")
    assert res.total_slides == 3
    for slide, expected in zip(res.slides, titles):
        assert slide.title_candidate == expected
        assert len(slide.blocks) == 1
        assert slide.blocks[0].block_type == "heading"
        assert slide.blocks[0].text == expected
        assert all("Institut Teknologi" not in (b.text or "") for b in slide.blocks)


def test_overlapping_right_arrows_and_spaced_arrows_both_emit_flow_paragraph():
    """Advisor repro: RIGHT_ARROW tips overlapping the next box by 80k EMU (spacing 1.1M) and non-overlapping (1.2M)."""
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.util import Emu

    expected_flow = " → ".join(f"step{i}" for i in range(10))

    for spacing in (1100000, 1200000):
        prs = Presentation()
        prs.slide_width = Inches(13.33)
        prs.slide_height = Inches(7.5)
        s = prs.slides.add_slide(prs.slide_layouts[6])

        for i in range(10):
            tb = s.shapes.add_textbox(Emu(i * spacing), Emu(2743200), Emu(800000), Emu(500000))
            tb.text_frame.text = f"step{i}"
            if i < 9:
                s.shapes.add_shape(
                    MSO_SHAPE.RIGHT_ARROW,
                    Emu(i * spacing + 820000),
                    Emu(2743200 + 150000),
                    Emu(360000),
                    Emu(200000),
                )

        res = inspect_pptx(_prs_bytes(prs), f"arrow-overlap-{spacing}")
        para_blocks = [b for b in res.slides[0].blocks if b.block_type == "paragraph"]
        assert len(para_blocks) == 1, f"spacing={spacing}: got {[b.text for b in para_blocks]}"
        assert para_blocks[0].text == expected_flow


def test_overlapping_down_arrows_emit_flow_and_arrow_inside_box_is_ignored():
    """Vertical DOWN_ARROW overlapping neighbour ends still connects; an arrow fully inside a box does not."""
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.util import Emu

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)

    # Slide 1: vertical chain where DOWN_ARROW tip overlaps the box below by 100k / 360k (~28%)
    s1 = prs.slides.add_slide(prs.slide_layouts[6])
    hdr = s1.shapes.add_textbox(Inches(0.5), Inches(0.3), Inches(10.0), Inches(0.6))
    rh = hdr.text_frame.paragraphs[0].add_run()
    rh.text = "Vertical Flow"
    rh.font.size = Pt(32)
    labels = ["Input", "Process", "Output"]
    for i, lbl in enumerate(labels):
        y = 1400000 + i * 1100000
        tb = s1.shapes.add_textbox(Emu(3000000), Emu(y), Emu(2000000), Emu(800000))
        tb.text_frame.text = lbl
        if i < len(labels) - 1:
            s1.shapes.add_shape(
                MSO_SHAPE.DOWN_ARROW,
                Emu(3800000),
                Emu(y + 820000),
                Emu(400000),
                Emu(380000),  # tip overlaps next box by 100000 EMU
            )

    # Slide 2: arrow fully inside a text box is not treated as a connector
    s2 = prs.slides.add_slide(prs.slide_layouts[6])
    big = s2.shapes.add_textbox(Inches(1.0), Inches(2.0), Inches(8.0), Inches(3.0))
    big.text_frame.text = "First paragraph inside box"
    s2.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(2.0), Inches(2.5), Inches(0.8), Inches(0.4))
    other = s2.shapes.add_textbox(Inches(1.0), Inches(5.5), Inches(8.0), Inches(1.0))
    other.text_frame.text = "Second box below"

    res = inspect_pptx(_prs_bytes(prs), "down-and-inside")
    s1_paras = [b.text for b in res.slides[0].blocks if b.block_type == "paragraph"]
    assert s1_paras == ["Input → Process → Output"]

    s2_texts = " ".join(b.text or "" for b in res.slides[1].blocks)
    assert "→" not in s2_texts


def test_lone_full_slide_picture_is_content_not_background():
    photo, backdrop = io.BytesIO(), io.BytesIO()
    Image.new("RGB", (320, 240), (240, 230, 210)).save(photo, format="PNG")
    Image.new("RGB", (320, 240), (20, 90, 100)).save(backdrop, format="PNG")
    prs = Presentation()
    alone = prs.slides.add_slide(prs.slide_layouts[6])
    behind_text = prs.slides.add_slide(prs.slide_layouts[1])
    behind_text.shapes.title.text = "Key sizes"
    behind_text.placeholders[1].text = "Longer keys are harder to break"
    for slide, picture in ((alone, photo), (behind_text, backdrop)):
        picture.seek(0)
        slide.shapes.add_picture(picture, 0, 0, prs.slide_width, prs.slide_height)
    buf = io.BytesIO()
    prs.save(buf)

    result = inspect_pptx(buf.getvalue(), "doc-lone-photo")

    suggested = {i.page_number: i.suggested_decorative for i in result.issues if i.issue_type == "missing_alt"}
    assert suggested == {1: False, 2: True}
    # The scanned slide's own item carries the picture, so it can be shown and its text read
    picture, scan = (next(i for i in result.issues if i.page_number == 1 and i.issue_type == t)
                     for t in ("missing_alt", "image_only_slide"))
    assert scan.crop_image_base64 and scan.crop_image_base64 == picture.crop_image_base64
    assert scan.image_sha256 == picture.image_sha256
    assert result.stats.suggested_decorative_images == 1
    assert result.stats.image_only_slides == 1
