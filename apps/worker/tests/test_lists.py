"""List detection for PPTX and PDF, and additive list fields."""

import io

import pymupdf
from lxml import etree
from pptx import Presentation
from pptx.oxml.ns import qn

from parsers.lists import split_list_lines
from parsers.pdf_parser import inspect_pdf
from parsers.pptx_parser import inspect_pptx

A14 = "http://schemas.microsoft.com/office/drawing/2010/main"
M = "http://schemas.openxmlformats.org/officeDocument/2006/math"


def _paragraphs(build):
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[1])
    slide.shapes.title.text = "Title"
    build(slide)
    buf = io.BytesIO()
    prs.save(buf)
    result = inspect_pptx(buf.getvalue(), "d")
    return result, [b for b in result.slides[0].blocks if b.block_type == "paragraph"]


def test_pptx_bullets_inherited_from_master_with_nesting_and_opt_out():
    def build(slide):
        tf = slide.placeholders[1].text_frame
        tf.text = "First"
        nested = tf.add_paragraph()
        nested.text, nested.level = "Nested", 1
        plain = tf.add_paragraph()
        plain.text = "Closing sentence"
        etree.SubElement(plain._p.get_or_add_pPr(), qn("a:buNone"))

    _, paras = _paragraphs(build)
    assert [(p.text, p.list_level) for p in paras] == [("First", 0), ("Nested", 1), ("Closing sentence", None)]


def test_pptx_numbering_scheme_and_start():
    def build(slide):
        tf = slide.placeholders[1].text_frame
        tf.text = "Step"
        auto = etree.SubElement(tf.paragraphs[0]._p.get_or_add_pPr(), qn("a:buAutoNum"))
        auto.set("type", "alphaLcParenR")
        auto.set("startAt", "3")

    _, paras = _paragraphs(build)
    assert (paras[0].list_ordered, paras[0].list_marker, paras[0].list_start) == (True, "a", 3)


def test_pptx_text_box_without_bullets_is_not_a_list():
    def build(slide):
        slide.shapes.add_textbox(0, 3000000, 3000000, 500000).text_frame.text = "Caption"

    _, paras = _paragraphs(build)
    assert paras[0].list_level is None


def test_pptx_equation_stays_inside_its_bullet():
    def build(slide):
        p = slide.placeholders[1].text_frame.paragraphs[0]
        p.add_run().text = "Power rule "
        p._p.append(
            etree.fromstring(
                f'<a14:m xmlns:a14="{A14}" xmlns:m="{M}"><m:oMath><m:r><m:t>x</m:t></m:r></m:oMath></a14:m>'
            )
        )

    result, paras = _paragraphs(build)
    assert paras[0].list_level == 0
    assert paras[0].inline_math_ids == ["s1-math-1"]
    assert "{{math:s1-math-1}}" in paras[0].text
    assert result.stats.omml_formulas == 1


def test_pdf_merged_bullets_become_separate_items():
    doc = pymupdf.open()
    page = doc.new_page()
    # insert_htmlbox embeds a font that has the bullet glyph
    page.insert_htmlbox(pymupdf.Rect(60, 40, 500, 90), "<h1>Limits</h1>")
    page.insert_htmlbox(
        pymupdf.Rect(60, 200, 500, 320),
        "<p>Three facts:<br>• The first fact<br>• The second fact<br>continues here<br>• The third fact</p>",
    )
    blocks = [b for b in inspect_pdf(doc.tobytes(), "d").slides[0].blocks if b.block_type == "paragraph"]
    assert [(b.text, b.list_level) for b in blocks] == [
        ("Three facts:", None),
        ("The first fact", 0),
        ("The second fact continues here", 0),
        ("The third fact", 0),
    ]


def test_split_list_lines_keeps_ordinary_text_whole():
    assert [p.info for p in split_list_lines(["3. Results of the experiment", "and discussion"])] == [None]
    assert [p.info for p in split_list_lines(["MA1201 • Official"])] == [None]
    numbered = split_list_lines(["1. Find the limits", "2. Integrate"])
    assert [(p.text, p.info.start) for p in numbered] == [("Find the limits", 1), ("Integrate", 2)]


def test_split_list_lines_nests_by_glyph():
    parts = split_list_lines(["•", "Outer", "▪ Inner", "• Outer again"])
    assert [(p.text, p.info.level) for p in parts] == [("Outer", 0), ("Inner", 1), ("Outer again", 0)]
