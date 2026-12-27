"""Unit tests for PyMuPDF (.pdf) parser covering U+0DB1 corruption, image crops, and scanned pages."""

import io
import pymupdf
from PIL import Image
from parsers.pdf_parser import _glyph_anomalies, _page_images, inspect_pdf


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
    # Replicates F-10 corruption from EqualDoc.md Slide 8 via insert_htmlbox (embeds U+0DB1 cleanly)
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


def test_short_heading_above_long_bullet_list_keeps_all_words():
    """(a) Numbered section heading above a long bullet list wins as title and no bullet word is lost."""
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_text((59, 72), "11 Ringkasan", fontname="hebo", fontsize=18)
    bullets = [
        "• Quantum machine learning memadukan sirkuit kuantum dengan data klasik untuk tugas klasifikasi.",
        "• Supervised learning memakai label sejak awal, sedangkan unsupervised learning mencari pola tanpa label.",
        "• Feature map dan kernel membantu mengungkap struktur ruang fitur yang tidak linear.",
        "• Evaluasi jujur selalu membandingkan baseline klasik, biaya encoding, serta kedalaman sirkuit.",
    ]
    y = 104
    for item in bullets:
        p.insert_textbox(pymupdf.Rect(59, y, 550, y + 34), item, fontname="helv", fontsize=11)
        y += 34

    res = inspect_pdf(doc.tobytes(), "doc-bullets")
    doc.close()

    slide = res.slides[0]
    assert slide.title_candidate == "11 Ringkasan"
    headings = [b for b in slide.blocks if b.block_type == "heading"]
    assert headings[0].element_id == "p1-title"
    assert headings[0].text == "11 Ringkasan"

    emitted = " ".join((b.text or "") for b in slide.blocks).lower()
    for word in ("klasifikasi", "unsupervised", "mengungkap", "kedalaman", "sirkuit"):
        assert word in emitted


def test_edge_page_numbers_and_numbered_running_footers_dropped_body_kept():
    """(b) Bottom page number and numbered running footer on 3 pages are dropped; body numbers stay."""
    doc = pymupdf.open()
    for idx, pnum in enumerate((7, 8, 9), start=1):
        p = doc.new_page(width=612, height=792)
        p.insert_text((60, 70), f"Bagian {idx} Pengenalan", fontname="hebo", fontsize=18)
        p.insert_text((60, 320), "Langkah 1 lalu 2 tetap menjadi isi utama halaman.", fontname="helv", fontsize=11)
        p.insert_text((60, 360), "2026", fontname="helv", fontsize=11)
        # Running footer with changing page number inside bottom 10% band
        p.insert_text((60, 758), f"Bab 2 Judul | ITS {pnum}", fontname="helv", fontsize=8.5)
        # Standalone page number inside bottom 8% band
        p.insert_text((540, 766), str(pnum), fontname="helv", fontsize=8.5)

    res = inspect_pdf(doc.tobytes(), "doc-footers")
    doc.close()

    assert res.total_slides == 3
    for slide, pnum in zip(res.slides, (7, 8, 9)):
        texts = [b.text or "" for b in slide.blocks]
        assert not any("Bab 2 Judul" in t or "| ITS" in t for t in texts)
        assert not any(t.strip() == str(pnum) for t in texts)
        assert any("Langkah 1 lalu 2" in t for t in texts)
        assert any(t.strip() == "2026" for t in texts)


def test_edge_page_number_variants_dropped():
    """Page number formats ('12 / 40', 'Page 12', 'Halaman 12', roman 'iv') in top/bottom 8% are dropped."""
    doc = pymupdf.open()
    variants = ["12 / 40", "Page 12", "Halaman 12", "iv"]
    for idx, label in enumerate(variants, start=1):
        p = doc.new_page(width=612, height=792)
        p.insert_text((60, 90), f"Topik Pembahasan {idx}", fontname="hebo", fontsize=18)
        p.insert_text(
            (60, 150),
            f"Paragraf isi bagian {idx} yang harus selalu terbaca oleh screen reader.",
            fontname="helv",
            fontsize=11,
        )
        # Put first two in top 8% and last two in bottom 8%
        y = 32 if idx <= 2 else 764
        p.insert_text((280, y), label, fontname="helv", fontsize=9)

    res = inspect_pdf(doc.tobytes(), "doc-pnum-variants")
    doc.close()

    for slide, label in zip(res.slides, variants):
        texts = [b.text or "" for b in slide.blocks]
        assert not any(t.strip() == label for t in texts)
        assert any("screen reader" in t for t in texts)


def test_table_header_row_is_not_page_title_and_padded_grid_detected():
    """(c) 3-column table header row near top is not chosen as title; heading above wins and table is detected."""
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_text((59, 72), "9 Pemecahan masalah praktikum", fontname="hebo", fontsize=18)

    cols = [66, 182, 344, 545]
    rows_data = [
        ["Gejala", "Penyebab umum", "Perbaikan"],
        ["ModuleNotFoundError", "Paket terpasang pada environment berbeda", "Jalankan instalasi lalu restart runtime."],
        ["Gagal mengunduh CSV", "Akses jaringan atau URL diblokir", "Unduh dataset manual dan unggah ke Colab."],
    ]
    top = 90
    row_h = 44
    for r_i, row in enumerate(rows_data):
        y0 = top + r_i * row_h
        y1 = y0 + row_h
        for c_i, cell in enumerate(row):
            x0, x1 = cols[c_i], cols[c_i + 1]
            # Mimic Word/LibreOffice outer + inner padded filled rects plus thin cell borders
            fill = (0.04, 0.19, 0.28) if r_i == 0 else (0.97, 0.98, 0.99)
            p.draw_rect(pymupdf.Rect(x0, y0, x1, y1), color=None, fill=fill)
            p.draw_rect(pymupdf.Rect(x0 + 5, y0 + 5, x1 - 5, y1 - 5), color=None, fill=fill)
            font = "hebo" if r_i == 0 else "helv"
            rc = p.insert_textbox(pymupdf.Rect(x0 + 6, y0 + 6, x1 - 6, y1 - 4), cell, fontname=font, fontsize=9)
            assert rc >= 0
    # Thin grid lines
    for r_i in range(len(rows_data) + 1):
        y = top + r_i * row_h
        p.draw_line((cols[0], y), (cols[-1], y), width=0.6)
    for x in cols:
        p.draw_line((x, top), (x, top + len(rows_data) * row_h), width=0.6)

    res = inspect_pdf(doc.tobytes(), "doc-table-header")
    doc.close()

    slide = res.slides[0]
    assert slide.title_candidate == "9 Pemecahan masalah praktikum"
    headings = [b for b in slide.blocks if b.block_type == "heading"]
    assert headings[0].text == "9 Pemecahan masalah praktikum"
    tables = [b for b in slide.blocks if b.block_type == "table"]
    assert len(tables) == 1
    assert tables[0].headers == ["Gejala", "Penyebab umum", "Perbaikan"]
    assert len(tables[0].rows) == 2
    assert "environment berbeda" in tables[0].rows[0][1]


def test_unruled_table_header_row_is_not_page_title():
    """Borderless 3-column table header at the top is still rejected as page title."""
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    cols = [60, 220, 390]
    rows_data = [
        ["Gejala", "Penyebab umum", "Perbaikan"],
        ["Error modul", "Paket belum ada", "Pasang ulang paket"],
        ["Timeout", "Jaringan lambat", "Coba ulang koneksi"],
    ]
    for r_i, row in enumerate(rows_data):
        y = 90 + r_i * 26
        font = "hebo" if r_i == 0 else "helv"
        for c_i, cell in enumerate(row):
            p.insert_text((cols[c_i], y), cell, fontname=font, fontsize=11)

    res = inspect_pdf(doc.tobytes(), "doc-borderless-table")
    doc.close()

    slide = res.slides[0]
    assert slide.title_candidate is None or "Gejala" not in slide.title_candidate
    assert any(i.issue_type == "missing_title" for i in res.issues)


def test_long_references_list_as_only_top_text_has_no_truncation_loss():
    """(d) Long references list as the only top text is never truncated into a lossy heading."""
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    refs = (
        "• IBM Quantum Learning. Data encoding. https://quantum.cloud.ibm.com/learning/data-encoding\n"
        "• Schuld, M. and Petruccione, F. Supervised Learning with Quantum Computers. Springer (2018).\n"
        "• Havlicek, V. et al. Supervised learning with quantum-enhanced feature spaces. Nature (2019).\n"
        "• Liu, Y., Arunachalam, S., and Temme, K. Rigorous quantum speed-up in supervised learning (2021)."
    )
    p.insert_textbox(pymupdf.Rect(59, 60, 550, 320), refs, fontname="helv", fontsize=10.5)

    res = inspect_pdf(doc.tobytes(), "doc-refs-only")
    doc.close()

    slide = res.slides[0]
    assert slide.title_candidate is None
    assert any(i.issue_type == "missing_title" and i.draft_heading == "Page 1" for i in res.issues)
    emitted = " ".join((b.text or "") for b in slide.blocks).lower()
    for word in ("encoding", "petruccione", "springer", "havlicek", "arunachalam", "temme", "rigorous"):
        assert word in emitted


def test_title_block_with_smaller_subtext_emits_remainder_as_body():
    """Safety net: if title block has smaller lines skipped by big_text(), those lines are emitted as body."""
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_htmlbox(
        pymupdf.Rect(59, 60, 520, 180),
        (
            '<div style="line-height:1.15;">'
            '<span style="font-size:22px;font-weight:bold;">Pengantar Sistem Cerdas</span><br/>'
            '<span style="font-size:11px;">Subjudul penjelas yang tidak boleh hilang dari pembacaan NVDA.</span>'
            '</div>'
        ),
    )

    res = inspect_pdf(doc.tobytes(), "doc-safety-net")
    doc.close()

    slide = res.slides[0]
    assert slide.title_candidate == "Pengantar Sistem Cerdas"
    emitted = " ".join((b.text or "") for b in slide.blocks).lower()
    assert "pengantar sistem cerdas" in emitted
    assert "tidak boleh hilang" in emitted
    assert "nvda" in emitted


def test_letter_spaced_tracked_capitals_rebuilt_cleanly():
    """Wide-tracked capitals drawn letter-by-letter ('B A G I A N   1') rebuild as 'BAGIAN 1'."""
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_text((59, 68), "E-Government", fontname="hebo", fontsize=24)

    font = pymupdf.Font("hebo")
    sz = 12.5
    track_gap = 2.05
    word_gap = 7.4
    x = 59.0
    for ch in "BAGIAN":
        p.insert_text((x, 108), ch, fontname="hebo", fontsize=sz)
        x += font.text_length(ch, fontsize=sz) + track_gap
    x += word_gap - track_gap
    p.insert_text((x, 108), "1", fontname="hebo", fontsize=sz)

    # Normal body text with legitimate spaces must stay untouched
    p.insert_text((59, 150), "Layanan publik digital untuk warga kota.", fontname="helv", fontsize=11)
    p.insert_text((59, 180), "Pilihan A B C D tetap terpisah.", fontname="helv", fontsize=11)

    res = inspect_pdf(doc.tobytes(), "doc-tracked")
    doc.close()

    texts = [b.text or "" for b in res.slides[0].blocks]
    assert any(t.strip() == "BAGIAN 1" for t in texts)
    assert not any("B A G" in t or "B AG" in t for t in texts)
    assert any("Pilihan A B C D tetap terpisah." in t for t in texts)


def test_one_word_headings_become_page_title():
    """One-word headings (>=1.2x body or >=18pt alone) become confident titles; stat callouts/bullets stay excluded."""
    titles = ["Pendahuluan", "Referensi", "Glosarium", "Kesimpulan", "1 Pendahuluan", "Heading 0"]
    doc = pymupdf.open()
    for title in titles:
        p = doc.new_page(width=612, height=792)
        p.insert_text((72, 72), title, fontsize=22)
        p.insert_textbox(pymupdf.Rect(72, 100, 540, 700), "Ini adalah paragraf isi. " * 20, fontsize=11)

    # Page whose only text is a single 22pt heading
    p_solo = doc.new_page(width=612, height=792)
    p_solo.insert_text((72, 72), "Pendahuluan", fontsize=22)

    # Negative cases: stat callout / percentage / bullet item must NOT become title
    for bad in ("2026", "85%", "• Pendahuluan"):
        p_bad = doc.new_page(width=612, height=792)
        p_bad.insert_text((72, 72), bad, fontsize=22)
        p_bad.insert_textbox(pymupdf.Rect(72, 100, 540, 700), "Ini adalah paragraf isi. " * 20, fontsize=11)

    res = inspect_pdf(doc.tobytes(), "doc-one-word")
    doc.close()

    for idx, expected in enumerate(titles):
        slide = res.slides[idx]
        assert slide.title_candidate == expected
        assert slide.title_text == expected
        assert slide.blocks[0].element_id == f"p{idx + 1}-title"
        assert slide.blocks[0].text == expected
        assert not [i for i in res.issues if i.page_number == idx + 1 and i.issue_type == "missing_title"]

    solo = res.slides[len(titles)]
    assert solo.title_candidate == "Pendahuluan"
    assert solo.title_text == "Pendahuluan"
    assert solo.blocks[0].text == "Pendahuluan"
    assert not [i for i in res.issues if i.page_number == len(titles) + 1 and i.issue_type == "missing_title"]

    for offset, bad in enumerate(("2026", "85%", "• Pendahuluan")):
        slide = res.slides[len(titles) + 1 + offset]
        assert slide.title_candidate != bad


def test_truncated_pdf_raises_value_error():
    """Truncated PDF (missing pages / code=7 RuntimeError, 0 pages, or broken header) raises ValueError."""
    import pytest

    # Reproduces PyMuPDF `RuntimeError: code=7: Invalid number of pages` on len(doc)
    # when /Pages declares kids that were cut off by truncation.
    truncated_mid_pages = (
        b"%PDF-1.7\n"
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"2 0 obj\n<< /Type /Pages /Count 25 /Kids [ 3 0 R 16 0 R 23 0 R ] >>\nendobj\n"
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n"
        b"4 0 obj\n<< /Length 6000 >>\nstream\n" + (b"x" * 4800)
    )
    with pytest.raises(ValueError, match="damaged or incomplete"):
        inspect_pdf(truncated_mid_pages, "doc-truncated-pages")

    # Truncated before any /Pages tree (len(doc) == 0)
    truncated_zero = (
        b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"3 0 obj\n<< /Length 6000 >>\nstream\n" + (b"x" * 4800)
    )
    with pytest.raises(ValueError, match="damaged or incomplete"):
        inspect_pdf(truncated_zero, "doc-truncated-zero")

    # Truncated header/body that fails fitz.open directly
    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_text((72, 72), "Judul Halaman", fontsize=20)
    full_bytes = doc.tobytes()
    doc.close()
    with pytest.raises(ValueError, match="damaged or incomplete"):
        inspect_pdf(full_bytes[:120], "doc-truncated-head")


def test_encrypted_pdf_raises_password_protected_value_error():
    """Password-protected PDF raises ValueError('PDF is password-protected')."""
    import pytest

    doc = pymupdf.open()
    p = doc.new_page(width=612, height=792)
    p.insert_text((72, 72), "Rahasia Negara", fontsize=20)
    enc_bytes = doc.tobytes(
        encryption=pymupdf.PDF_ENCRYPT_AES_256,
        user_pw="secret123",
        owner_pw="owner123",
    )
    doc.close()

    with pytest.raises(ValueError, match="PDF is password-protected"):
        inspect_pdf(enc_bytes, "doc-encrypted")


def test_symbol_font_bullets_are_not_damaged_math():
    assert _glyph_anomalies("\uf07d", "ABCDEF+Wingdings3") == set()
    assert _glyph_anomalies("\uf0b7", "SymbolMT") == set()
    # Symbol-font integral and Sinhala corruption must still be flagged.
    assert _glyph_anomalies("\uf0f2", "SymbolMT") == {"private_use_area_glyph"}
    assert _glyph_anomalies("\u0db1", "Wingdings3") == {"sinhala_integral_corruption_U+0DB1"}


def test_identical_images_under_different_xrefs_counted_once_per_placement():
    class Page:
        def get_images(self, full=True):
            return [(x, 0, 40, 30) for x in (1, 2, 3)] + [(4, 0, 80, 60)]

        def get_image_rects(self, xref):
            if xref == 4:  # different image stacked on the first placement
                return [pymupdf.Rect(0, 0, 50, 50)]
            return [pymupdf.Rect(60 * i, 0, 60 * i + 50, 50) for i in range(3)]

    assert len(_page_images(Page())) == 4


def test_transparent_picture_is_shown_on_white_not_black():
    """PowerPoint exports a logo's transparency as a separate mask."""
    import base64

    logo = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
    logo.paste((10, 90, 110, 255), (60, 60, 140, 140))
    png = io.BytesIO()
    logo.save(png, format="PNG")
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 60), "Transparent logo", fontsize=24)
    page.insert_text((72, 100), "Some body text so that this page is not a scan.", fontsize=12)
    page.insert_image(pymupdf.Rect(100, 200, 300, 400), stream=png.getvalue())

    issues = [i for i in inspect_pdf(doc.tobytes(), "doc-mask").issues if i.issue_type == "missing_alt"]
    crop = Image.open(io.BytesIO(base64.b64decode(issues[0].crop_image_base64.split(",", 1)[1]))).convert("RGB")
    assert crop.getpixel((5, 5)) == (255, 255, 255)
    assert crop.getpixel((crop.width // 2, crop.height // 2)) == (10, 90, 110)
