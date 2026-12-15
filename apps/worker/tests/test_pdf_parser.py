"""Unit tests for PyMuPDF (.pdf) parser covering U+0DB1 corruption, image crops, and scanned pages."""

import io
import pymupdf
from PIL import Image
from parsers.pdf_parser import inspect_pdf


def _png_bytes(color: tuple[int, int, int], size: tuple[int, int] = (240, 160)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


def test_inspect_pdf_corrupted_glyph_and_images():
    doc = pymupdf.open()

    # Page 1: Heading + normal paragraph + corrupted Sinhala integral glyph (U+0DB1 `න`) + embedded diagram
    p1 = doc.new_page(width=612, height=792)
    p1.insert_text((50, 70), "Integral Calculus Lecture", fontsize=20)
    p1.insert_text((50, 130), "The area under the curve is computed below.", fontsize=12)
    # Replicates F-10 corruption from Equadoc.md Slide 8 via insert_htmlbox (embeds U+0DB1 cleanly)
    p1.insert_htmlbox(
        pymupdf.Rect(50, 165, 500, 215),
        '<p style="font-size:14px;">L = L1 + L2 = &#x0DB1; 0 1 3x dx = 19/6</p>',
    )
    p1.insert_image(pymupdf.Rect(50, 260, 350, 440), stream=_png_bytes((20, 120, 200)))

    # Page 2: Scanned / image-only page
    p2 = doc.new_page(width=612, height=792)
    p2.insert_image(pymupdf.Rect(20, 20, 592, 772), stream=_png_bytes((220, 220, 220), (600, 760)))

    pdf_bytes = doc.tobytes()
    doc.close()

    res = inspect_pdf(pdf_bytes, "doc-pdf-1")

    assert res.file_type == "pdf"
    assert res.total_slides == 2
    assert res.stats.bitmap_formulas == 1
    # Stats count facts (the web derives readiness from them): the diagram and the scan both lack alt,
    # and the scanned page has no title. Issues stay folded: one missing_alt, one image_only_slide.
    assert res.stats.missing_alt == 2
    assert res.stats.missing_titles == 1
    assert len([i for i in res.issues if i.issue_type == "missing_alt"]) == 1
    assert res.stats.image_only_slides == 1
    # A scanned page yields exactly one issue (OCR draft covers title, alt and text).
    assert [i.issue_type for i in res.issues if i.page_number == 2] == ["image_only_slide"]

    formula_issues = [i for i in res.issues if i.issue_type == "formula_bitmap"]
    assert len(formula_issues) == 1
    assert "sinhala_integral_corruption_U+0DB1" in formula_issues[0].region_meta["corrupted_glyphs"]
    assert (formula_issues[0].crop_image_base64 or "").startswith("data:image/png;base64,")

    assert res.slides[0].title_candidate == "Integral Calculus Lecture"


def test_corrupt_pdf_raises_value_error():
    import pytest
    with pytest.raises(ValueError, match="Invalid PDF"):
        inspect_pdf(b"not-a-pdf", "bad-pdf")
