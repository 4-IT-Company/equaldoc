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
