"""Worker readiness must equal the web app's formula (apps/web/src/lib/server-db.ts)."""

import io

import pymupdf
from pptx import Presentation
from pptx.util import Inches

from parsers.pdf_parser import inspect_pdf
from parsers.pptx_parser import inspect_pptx


def web_readiness(res) -> float:
    """Port of buildDocumentFromWorkerInspection's computedReadiness, before any verification."""
    s = res.stats
    equations = s.omml_formulas + s.bitmap_formulas
    total = equations + s.total_images + res.total_slides
    passed = max(0, s.total_images - s.missing_alt) + max(0, res.total_slides - s.missing_titles)
    return round(passed / total * 100) if total else round(res.readiness_score_initial)


def _pdf() -> bytes:
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_text((50, 70), "Signals and Systems", fontsize=22)
    p.insert_text((50, 120), "The Fourier transform maps time to frequency.", fontsize=12)
    q = doc.new_page(width=612, height=792)
    q.insert_text((50, 120), "untitled body text on the second page", fontsize=12)
    return doc.tobytes()


def _pptx() -> bytes:
    prs = Presentation()
    s1 = prs.slides.add_slide(prs.slide_layouts[0])
    s1.shapes.title.text = "Week 3"
    s2 = prs.slides.add_slide(prs.slide_layouts[6])
    box = s2.shapes.add_textbox(Inches(1), Inches(1), Inches(5), Inches(1))
    box.text_frame.text = "no title here"
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def test_pdf_readiness_matches_web():
    res = inspect_pdf(_pdf(), "r")
    assert round(res.readiness_score_initial) == web_readiness(res)


def test_pptx_readiness_matches_web():
    res = inspect_pptx(_pptx(), "r")
    assert round(res.readiness_score_initial) == web_readiness(res)


def _settled(res):
    total = {"equations": 0, "images": 0, "titles": 0}
    for issue in res.issues:
        for kind, n in issue.region_meta["checks"].items():
            total[kind] += n
    return total


def _failing(res):
    s = res.stats
    return {"equations": s.omml_formulas + s.bitmap_formulas, "images": s.missing_alt, "titles": s.missing_titles}


def _scanned_and_logo_pdf() -> bytes:
    """A scanned page (pictures only) plus a logo repeated on 4 titled pages."""
    import pymupdf as _p

    def png(color):
        pix = _p.Pixmap(_p.csRGB, _p.IRect(0, 0, 120, 60), 0)
        pix.set_rect(pix.irect, color)
        return pix.tobytes("png")

    doc = _p.open()
    scan = doc.new_page(width=612, height=792)
    scan.insert_image(_p.Rect(10, 10, 602, 782), stream=png((200, 200, 200)))
    logo = png((10, 60, 160))
    for n in range(4):
        p = doc.new_page(width=612, height=792)
        p.insert_text((50, 70), f"Lecture {n + 1}: Vector Spaces", fontsize=22)
        p.insert_text((50, 120), "A basis spans the space and is linearly independent.", fontsize=12)
        p.insert_image(_p.Rect(540, 740, 600, 770), stream=logo)
    return doc.tobytes()


def test_checks_settle_every_failing_check():
    for res in (inspect_pdf(_pdf(), "a"), inspect_pptx(_pptx(), "b"), inspect_pdf(_scanned_and_logo_pdf(), "c")):
        assert _settled(res) == _failing(res), res.document_id
