"""Counter-cases from the independent audit of the PDF heuristics (built-in fonts only)."""

import pymupdf
import pytest

from parsers.pdf_parser import inspect_pdf

W, H = 595.0, 842.0
BODY = (
    "Paragraf ini menjelaskan konsep dasar secara singkat agar halaman memiliki teks isi yang cukup "
    "untuk dianalisis oleh parser dokumen."
)


def _page(doc: pymupdf.Document) -> pymupdf.Page:
    p = doc.new_page(width=W, height=H)
    p.insert_text((72, 80), "Bab Satu Pendahuluan Materi", fontname="hebo", fontsize=20)
    p.insert_textbox(pymupdf.Rect(72, 100, 520, 160), BODY, fontname="tiro", fontsize=11)
    return p


def _issues(build) -> dict:
    doc = pymupdf.open()
    build(doc)
    res = inspect_pdf(doc.tobytes(), "t")
    kinds: dict = {}
    for i in res.issues:
        kinds[i.issue_type] = kinds.get(i.issue_type, 0) + 1
    return kinds


@pytest.mark.parametrize(
    "equation",
    [
        "y = 0.5(x + 1)",  # decimal point before "(" is not a method call
        "F = 9.8(m1 + m2)",
        "v_t = v_0 + a t",  # short subscripted names are not snake_case code
    ],
)
def test_upright_equations_are_not_code(equation):
    assert _issues(lambda d: _page(d).insert_text((200, 250), equation, fontname="tiro", fontsize=14)) == {
        "formula_bitmap": 1
    }


def test_numbered_equation_is_not_a_table_row():
    def build(doc):
        p = _page(doc)
        p.insert_text((200, 250), "E = m c^2 + k", fontname="tiro", fontsize=14)
        p.insert_text((500, 250), "(1)", fontname="tiro", fontsize=14)

    assert _issues(build) == {"formula_bitmap": 1}


def test_equation_beside_a_second_column_heading():
    def build(doc):
        p = _page(doc)
        p.insert_text((80, 260), "s = (x - m)^2 / N", fontname="tiro", fontsize=13)
        p.insert_text((330, 260), "Contoh Soal Kedua", fontname="hebo", fontsize=12)
        p.insert_textbox(pymupdf.Rect(330, 275, 540, 360), BODY, fontname="tiro", fontsize=11)

    assert _issues(build) == {"formula_bitmap": 1}


def test_italic_captions_are_not_equations():
    def build(doc):
        p = _page(doc)
        p.insert_text((72, 260), "Gambar 3. Akurasi model pada ukuran batch = 32 dan 64 epoch", fontname="tiit", fontsize=9)
        p.insert_text((72, 290), "Tabel 2. Hasil uji statistik untuk sampel n = 30 responden", fontname="tiit", fontsize=9)

    assert _issues(build) == {}


def test_big_picture_with_short_caption_is_one_issue():
    def build(doc):
        p = doc.new_page(width=W, height=H)
        pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 400, 400), 0)
        pix.clear_with(200)
        p.insert_image(pymupdf.Rect(40, 40, 555, 700), pixmap=pix)
        p.insert_text((250, 740), "Gambar 1", fontname="tiro", fontsize=11)

    doc = pymupdf.open()
    build(doc)
    res = inspect_pdf(doc.tobytes(), "t")
    assert [i.issue_type for i in res.issues] == ["image_only_slide"]
    # Stats still count the facts the web's readiness formula uses.
    assert res.stats.missing_alt == 1 and res.stats.missing_titles == 1
    assert res.readiness_score_initial == 0.0
