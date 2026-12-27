"""
PDF Structural Inspector, Diagnostic Classifier & Math Region Cropper (PyMuPDF).

Implements EqualDoc SSOT Section 11.1 and Fact F-10:
- Builds a document-first AST per page: title, sub-headings, paragraphs, semantic
  tables (``page.find_tables``), math blocks and figures, in reading order.
- Labels every audited element ``corrupted`` / ``needs_fix`` / ``clean``:
  * corrupted: substituted glyphs (Sinhala U+0DB1, U+FFFD, Private Use Area),
    linear /Alt over 100 characters, or scanned image-only pages.
  * needs_fix: images without /Alt, pages without a semantic heading,
    math regions that are not MathML yet.
  * clean: prose (symbols such as <= or +- kept as text), tables, tagged elements
    and decorative page renders whose text already lives in the text layer.
- Detects formulas without relying on Cambria Math: math fonts, math-dense
  short blocks, sub/superscript baseline shifts and vector fraction bars.
- Merges adjacent math fragments (fractions, integral limits, multi-line
  equations) into one crop with adaptive 14-16 pt padding.
- Finds figure regions inside full-page slide renders that carry an invisible
  OCR text layer (common for decks exported as images), so diagrams are not lost.
"""

from __future__ import annotations

import base64
import hashlib
import io
import logging
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import numpy as np
import pymupdf as fitz  # PyMuPDF
from PIL import Image

from parsers.lists import TextPart, split_list_lines
from schemas import (
    assign_checks,
    readiness_from_stats,
    DiagnosticCounts,
    InspectionResult,
    InspectionStats,
    IssueDraft,
    SlideBlock,
    SlideDocument,
)

logger = logging.getLogger("equadoc-worker.pdf")

MATH_FONT_KEYWORDS = (
    "cambriamath",
    "cmmi",
    "cmsy",
    "cmex",
    "msbm",
    "msam",
    "symbol",
    "stixmath",
    "stixtwomath",
    "asanamath",
    "mtex",
    "latinmodernmath",
    "xitsmath",
)

STRONG_MATH_CHARS = set("∫∬∭∮∑∏√∞≡≢≤≥≠≈∂∇∈∉∀∃⇒⇔±∓×÷⊕⊗∝∠⊂⊆∪∩〈〉⟨⟩‖")
ARROW_CHARS = set("→←↔↦⟶⟹")
OPERATOR_CHARS = set("=+−-*/^_<>()[]{}|") | STRONG_MATH_CHARS | ARROW_CHARS
# Unicode sub/superscripts (x⁽ʲ⁾, xᵢ, Kᵀ) are how Word/Docs export inline-styled math as text.
SCRIPT_CHARS = set("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₔₕₖₗₘₙₚₛₜᵢⱼᵣᵤᵥʲᵀᴺᵈᵖᵠ")
# Source code in a proportional font: long snake_case names (qnn_cnot_list = [), obj.method( calls,
# indented lines, keywords. Short subscripted names (v_t, x_i, sum_i) and 0.5( are mathematics.
CODE_RE = re.compile(
    r"\b[a-z][a-z0-9]+_[a-z0-9_]{2,}\s*[=(\[]|\b[A-Za-z_]\w*\.[A-Za-z_]\w*\(|^ {2,}\S"
    r"|\b(?:import|def|return|print)\b",
    re.MULTILINE,
)
EQ_NUMBER_RE = re.compile(r"^\(\s*[A-Za-z]?\d+(?:[.\-]\d+)*[a-z]?\s*\)$")  # (1), (2.3), (A1)
CAPTION_RE = re.compile(r"^\s*(?:gambar|tabel|figure|fig\.|table|grafik|diagram)\s*\d", re.IGNORECASE)
MONO_FONT_KEYWORDS = ("mono", "consolas", "courier", "menlo", "inconsolata", "sourcecode", "firacode", "lucidaconsole")
GREEK_RE = re.compile(r"[Ͱ-Ͽ]")
LONG_WORD_RE = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿ]{4,}")
# Stat callouts: currency/signed numbers ("Rp 21 T", "+12%", "±7,2%"), decimals/percentages
# ("5,02 juta t CO2e", "85%"), 4+ digit numbers ("2026"), or numbers followed by scale/unit words.
# Numbered section headings ("9 Pemecahan masalah", "1.4 Supervised learning", "15. Ringkasan") stay allowed.
STAT_CALLOUT_RE = re.compile(
    r"^\s*(?:"
    r"(?:Rp|US\$|\$|€|£)\s*[±+−\-]?\d"
    r"|[±+−\-]\s*\d"
    r"|\d+(?:[.,]\d+)?\s*%"
    r"|\d+,\d+"
    r"|\d{4,}\b"
    r"|\d+(?:\.\d+)?\s+(?:juta|ribu|miliar|triliun|persen|million|billion|thousand|t|kg|km|mw|gw|kw|co2\w*)\b"
    r")",
    re.IGNORECASE,
)
BULLET_CHARS = set("•●○◦▪▫■□▸▹►▻‣⁃")
BULLET_OR_LIST_RE = re.compile(
    r"^\s*(?:[•●○◦▪▫■□▸▹►▻‣⁃*]|[-–—]\s+|\(?[a-zA-Z]\)\s+|[a-zA-Z]\.\s+)"
)
NUMBERED_LIST_RE = re.compile(r"^\s*\d+\.\s+")
_PAGE_NUM_ARABIC_RE = re.compile(
    r"^\s*(?:[-–—]\s*)?(?:(?:page|halaman|hal\.?|p\.?)\s+)?\d{1,4}(?:\s*(?:/|of|dari)\s*\d{1,4})?(?:\s*[-–—])?\s*$",
    re.IGNORECASE,
)
_PAGE_NUM_ROMAN_RE = re.compile(
    r"^\s*(?:[-–—]\s*)?(?:(?:page|halaman|hal\.?|p\.?)\s+)?([ivxlc]+)(?:\s*[-–—])?\s*$",
    re.IGNORECASE,
)
_VALID_ROMAN_RE = re.compile(
    r"^c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$",
    re.IGNORECASE,
)


def _is_page_number_artifact(text: str, bbox: Tuple[float, float, float, float], ph: float) -> bool:
    """True when ``text`` is a standalone page number sitting in the top or bottom 8% band."""
    yc = 0.5 * (bbox[1] + bbox[3])
    if not (yc <= 0.08 * ph or yc >= 0.92 * ph):
        return False
    t = text.strip()
    if not t or len(t) > 30:
        return False
    if _PAGE_NUM_ARABIC_RE.fullmatch(t):
        return True
    m = _PAGE_NUM_ROMAN_RE.fullmatch(t)
    if m:
        rom = m.group(1)
        return bool(rom) and bool(_VALID_ROMAN_RE.fullmatch(rom))
    return False


def _in_margin_band(bbox: Sequence[float], ph: float, band: float = 0.10) -> bool:
    """True when a block sits completely inside the top or bottom margin band."""
    return bbox[3] <= band * ph or bbox[1] >= (1.0 - band) * ph


def _norm_digits(text: str) -> str:
    return re.sub(r"\d+", "#", re.sub(r"\s+", " ", text).strip())


def _looks_fragmented_line(text: str) -> bool:
    """Cheap pre-filter: True when a line looks split into tiny fragments by wide letter-spacing."""
    toks = text.split()
    if len(toks) < 3:
        return False
    short = sum(1 for t in toks if len(t) <= 3)
    tiny = sum(1 for t in toks if len(t) <= 2 and any(c.isalnum() for c in t))
    return short >= 0.5 * len(toks) and tiny >= 2


def _rebuild_tracked_line(
    page: "fitz.Page",
    line_bbox: Sequence[float],
    dict_text: str,
) -> Optional[str]:
    """
    Rebuild a wide-tracked (letter-spaced) line from ``rawdict`` character boxes.

    A gap between adjacent non-whitespace glyphs becomes a word space only when it is
    clearly larger than the line's typical inter-character tracking gap (> 2x median
    intra-word gap and > 0.25x font size). Returns ``None`` when the line does not
    exhibit uniform wide tracking, leaving normal text untouched.
    """
    try:
        rd = page.get_text("rawdict", clip=fitz.Rect(line_bbox), flags=TEXT_FLAGS)
    except Exception:
        return None
    ly0, ly1 = float(line_bbox[1]), float(line_bbox[3])
    chars: List[Tuple[str, Tuple[float, float, float, float], float]] = []
    for blk in rd.get("blocks", []):
        if blk.get("type") != 0:
            continue
        for ln in blk.get("lines", []):
            for sp in ln.get("spans", []):
                sz = float(sp.get("size", 0.0))
                for ch in sp.get("chars", []):
                    c = ch.get("c", "")
                    if not c.strip():
                        continue
                    cb = ch.get("bbox", (0.0, 0.0, 0.0, 0.0))
                    cy = 0.5 * (cb[1] + cb[3])
                    if ly0 - 1.0 <= cy <= ly1 + 1.0:
                        chars.append((c, tuple(cb), sz))  # type: ignore[arg-type]
    if len(chars) < 4 or sum(1 for c, _, _ in chars if c.isalpha()) < 3:
        return None
    chars.sort(key=lambda item: item[1][0])
    sizes = [sz for _, _, sz in chars if sz > 0]
    if not sizes:
        return None
    med_sz = float(np.median(sizes))
    gaps = [chars[i + 1][1][0] - chars[i][1][2] for i in range(len(chars) - 1)]
    med_gap = float(np.median(gaps))
    if med_gap < 0.08 * med_sz:
        return None
    init_thresh = max(2.0 * med_gap, 0.25 * med_sz)
    small_gaps = [g for g in gaps if g <= init_thresh]
    if len(small_gaps) < 0.5 * len(gaps):
        return None
    base_gap = float(np.median(small_gaps))
    if base_gap < 0.08 * med_sz or base_gap > 0.40 * med_sz:
        return None
    # Require most intra-word gaps to be genuinely tracked (not normal 0pt kerning + wide spaces).
    if sum(1 for g in small_gaps if g >= 0.05 * med_sz) < 0.7 * len(small_gaps):
        return None
    thresh = max(2.0 * base_gap, 0.25 * med_sz)
    has_word_gap = any(g > thresh for g in gaps)
    # Without a distinct word-space contrast, only merge when tracking is clearly narrower than a space.
    if not has_word_gap and (base_gap > 0.26 * med_sz or sum(1 for c, _, _ in chars if c.isalpha()) < 4):
        return None
    out = [chars[0][0]]
    for i, g in enumerate(gaps):
        if g > thresh:
            out.append(" ")
        out.append(chars[i + 1][0])
    rebuilt = re.sub(r"\s+", " ", "".join(out)).strip()
    return rebuilt if rebuilt and rebuilt != dict_text else None


def _fix_tracked_lines(page: "fitz.Page", td: Dict[str, Any]) -> None:
    """Repair letter-spaced lines in ``td`` in place before Pass 1 and Pass 2."""
    for blk in td.get("blocks", []):
        if blk.get("type") != 0:
            continue
        for ln in blk.get("lines", []):
            spans = ln.get("spans", [])
            if not spans:
                continue
            dict_text = re.sub(r"\s+", " ", "".join(sp.get("text", "") for sp in spans)).strip()
            if not dict_text or not _looks_fragmented_line(dict_text):
                continue
            rebuilt = _rebuild_tracked_line(page, ln.get("bbox", (0, 0, 0, 0)), dict_text)
            if rebuilt is None:
                continue
            dominant = max(spans, key=lambda sp: len(sp.get("text", "").strip()))
            ln["spans"] = [{**dominant, "text": rebuilt}]

INVISIBLE_TEXT = 3  # PDF text render mode 3 (OCR layers)
# Text-only extraction: keeping image blocks would decode every page render (~100x slower).
TEXT_FLAGS = fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES
APPROX_RE = re.compile(r"[±~≈]\s*(?=(?:Rp|US\$|\$)?\s?\d)")


@dataclass
class TextBlock:
    bbox: Tuple[float, float, float, float]
    lines: List[str]
    text: str
    max_size: float
    line_height: float
    bold: bool
    math_font_chars: int = 0
    total_chars: int = 0
    italic_chars: int = 0
    mono_chars: int = 0
    anomalies: List[str] = field(default_factory=list)
    has_script_shift: bool = False
    line_sizes: List[float] = field(default_factory=list)
    row_cells: int = 0  # >= 2: the "lines" are cells side by side on one row (a table row)

    def big_lines(self, ratio: float = 0.8) -> List[str]:
        """Lines set in (near) the block's largest size."""
        keep = [ln for ln, sz in zip(self.lines, self.line_sizes) if sz >= ratio * self.max_size]
        return keep or list(self.lines)

    def big_text(self, ratio: float = 0.8) -> str:
        """Lines set in (near) the block's largest size, e.g. a title without its kicker."""
        return _join_lines(self.big_lines(ratio)) or self.text

    def non_big_text(self, ratio: float = 0.8) -> str:
        """Smaller lines in the block omitted by ``big_text``."""
        rest = [ln for ln, sz in zip(self.lines, self.line_sizes) if sz < ratio * self.max_size]
        return _join_lines(rest)


# --------------------------------------------------------------------------- helpers


MAX_CROP_PX = 1024  # widest crop sent to the web and to Vision


def _render_png(page: "fitz.Page", clip: Optional[Any] = None, zoom: float = 2.0) -> bytes:
    """Render a page region straight at its final size (at most MAX_CROP_PX wide) as PNG."""
    rect = (fitz.Rect(clip) & page.rect) if clip is not None else page.rect
    z = max(0.25, min(zoom, MAX_CROP_PX / max(rect.width, 1.0)))
    return page.get_pixmap(clip=rect, matrix=fitz.Matrix(z, z), alpha=False).tobytes("png")


def _render_page_jpeg(page: "fitz.Page") -> bytes:
    """Whole-page render for scans and image-only pages: JPEG keeps photos and screenshots ~5x smaller."""
    z = max(0.25, min(2.0, MAX_CROP_PX / max(page.rect.width, 1.0)))
    return page.get_pixmap(matrix=fitz.Matrix(z, z), alpha=False).tobytes("jpeg", jpg_quality=82)


def _encode_png_bytes(png_bytes: bytes, max_width: int = MAX_CROP_PX) -> str:
    try:
        with Image.open(io.BytesIO(png_bytes)) as img:
            if img.format == "PNG" and 0 < img.width <= max_width:
                return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")
            if img.width > max_width:
                ratio = max_width / float(img.width)
                img = img.resize((max_width, max(1, int(img.height * ratio))), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            img.convert("RGB").save(buf, format="PNG", compress_level=6)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/png;base64,{b64}"
    except Exception:
        b64 = base64.b64encode(png_bytes).decode("ascii")
        return f"data:image/png;base64,{b64}"


def _norm_font(name: str) -> str:
    return (name or "").lower().replace("-", "").replace(" ", "").replace("_", "")


def _is_math_font(name: str) -> bool:
    f = _norm_font(name)
    if "+" in f:  # subset prefix e.g. ABCDEF+CMMI10
        f = f.split("+", 1)[1]
    return any(k in f for k in MATH_FONT_KEYWORDS)


# Printed ligatures that some screen readers skip or misread ("de\ufb01nite" -> "definite")
LIGATURES = str.maketrans({
    "\ufb00": "ff", "\ufb01": "fi", "\ufb02": "fl", "\ufb03": "ffi", "\ufb04": "ffl", "\ufb05": "st", "\ufb06": "st",
})


def _join_lines(lines: Sequence[str]) -> str:
    out = ""
    for ln in lines:
        ln = ln.strip()
        if not ln:
            continue
        if not out:
            out = ln
        elif out.endswith("-") and not out.endswith(" -"):
            out += ln
        else:
            out += " " + ln
    return re.sub(r"\s+", " ", out.translate(LIGATURES)).strip()


def _rect_overlap_ratio(inner: Sequence[float], outer: Sequence[float]) -> float:
    ix0, iy0 = max(inner[0], outer[0]), max(inner[1], outer[1])
    ix1, iy1 = min(inner[2], outer[2]), min(inner[3], outer[3])
    if ix1 <= ix0 or iy1 <= iy0:
        return 0.0
    area = max((inner[2] - inner[0]) * (inner[3] - inner[1]), 1e-6)
    return ((ix1 - ix0) * (iy1 - iy0)) / area


def _union(a: Sequence[float], b: Sequence[float]) -> Tuple[float, float, float, float]:
    return (min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))


def _glyph_anomalies(txt: str, font: str = "") -> Set[str]:
    found: Set[str] = set()
    # Wingdings/Webdings and the Symbol bullet are list markers, not damaged math. Other Symbol
    # glyphs stay flagged: the same code range holds integrals and sums.
    txt = txt.replace("\uf0b7", "")
    if any(k in _norm_font(font) for k in ("wingdings", "webdings")):
        txt = re.sub("[\ue000-\uf8ff]", "", txt)
    if "න" in txt:
        found.add("sinhala_integral_corruption_U+0DB1")
    if "�" in txt:
        found.add("replacement_char_U+FFFD")
    if any(0xE000 <= ord(c) <= 0xF8FF for c in txt):
        found.add("private_use_area_glyph")
    return found


def _to_text_block(raw: Dict[str, Any]) -> Optional[TextBlock]:
    lines_txt: List[str] = []
    line_sizes: List[float] = []
    anomalies: Set[str] = set()
    math_font_chars = 0
    total_chars = 0
    max_size = 0.0
    heights: List[float] = []
    bold_chars = 0
    italic_chars = 0
    mono_chars = 0
    script_shift = False
    line_boxes: List[Tuple[float, float, float, float]] = []

    for line in raw.get("lines", []):
        spans = line.get("spans", [])
        lt = "".join(sp.get("text", "") for sp in spans)
        lb = line.get("bbox", (0, 0, 0, 0))
        heights.append(max(lb[3] - lb[1], 1.0))
        non_ws = [sp for sp in spans if sp.get("text", "").strip()]
        sized_spans = [sp for sp in non_ws if sp.get("text", "").strip() not in BULLET_CHARS] or non_ws or spans
        base_size = max((float(sp.get("size", 0.0)) for sp in sized_spans), default=0.0)
        if lt.strip():
            lines_txt.append(lt)
            line_sizes.append(base_size)
            line_boxes.append(tuple(lb))  # type: ignore[arg-type]
        base_y = None
        for sp in sized_spans:
            if float(sp.get("size", 0.0)) == base_size:
                base_y = sp.get("origin", (0, 0))[1]
                break
        for sp in spans:
            txt = sp.get("text", "")
            stripped = txt.strip()
            size = float(sp.get("size", 0.0))
            if stripped and stripped not in BULLET_CHARS:
                max_size = max(max_size, size)
            total_chars += len(stripped)
            anomalies |= _glyph_anomalies(txt, sp.get("font", ""))
            if _is_math_font(sp.get("font", "")):
                math_font_chars += len(stripped)
            flags = int(sp.get("flags", 0))
            if flags & 16:
                bold_chars += len(stripped)
            if flags & 2:
                italic_chars += len(stripped)
            if flags & 8 or any(k in _norm_font(sp.get("font", "")) for k in MONO_FONT_KEYWORDS):
                mono_chars += len(stripped)
            # Sub/superscript: smaller span whose baseline shifts >= 15% of base size
            if (
                stripped
                and base_y is not None
                and base_size > 0
                and size <= 0.85 * base_size
                and abs(sp.get("origin", (0, base_y))[1] - base_y) >= 0.15 * base_size
            ):
                script_shift = True

    text = _join_lines(lines_txt)
    if not text:
        return None
    if max_size <= 0.0 and line_sizes:
        max_size = max(line_sizes)
    return TextBlock(
        row_cells=_row_cells(line_boxes),
        bbox=tuple(raw.get("bbox", (0, 0, 0, 0))),  # type: ignore[arg-type]
        lines=lines_txt,
        text=text,
        max_size=max_size,
        line_height=float(np.median(heights)) if heights else max_size or 12.0,
        bold=total_chars > 0 and bold_chars >= 0.6 * total_chars,
        math_font_chars=math_font_chars,
        total_chars=total_chars,
        italic_chars=italic_chars,
        mono_chars=mono_chars,
        anomalies=sorted(anomalies),
        has_script_shift=script_shift,
        line_sizes=line_sizes,
    )


def _row_cells(boxes: Sequence[Tuple[float, float, float, float]]) -> int:
    """Number of cells when every line sits on one shared row separated by column gaps, else 0."""
    if len(boxes) < 2:
        return 0
    ordered = sorted(boxes, key=lambda b: b[0])
    for prev, cur in zip(ordered, ordered[1:]):
        overlap = min(prev[3], cur[3]) - max(prev[1], cur[1])
        if overlap < 0.5 * min(prev[3] - prev[1], cur[3] - cur[1]) or cur[0] - prev[2] < 8.0:
            return 0
    return len(ordered)


RELATION_CHARS = set("=<>≤≥≈≠≡∈→⇒↔⟹")


def _split_row_block(raw: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Split a block whose lines sit side by side when an equation shares its baseline with
    unrelated text (a heading in the next column). The equation cells, with their "(1)" number,
    become one block and the remaining cells another, so each is classified on its own.
    Rows where every cell, or no cell, carries a relation sign are left whole.
    """
    lines = [ln for ln in raw.get("lines", []) if "".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()]
    if _row_cells([tuple(ln.get("bbox", (0, 0, 0, 0))) for ln in lines]) < 2:
        return [raw]

    def text_of(ln: Dict[str, Any]) -> str:
        return "".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()

    def is_eq(ln: Dict[str, Any]) -> bool:
        return any(c in RELATION_CHARS for c in text_of(ln))

    eq = [ln for ln in lines if is_eq(ln)]
    rest = [ln for ln in lines if not is_eq(ln) and not EQ_NUMBER_RE.match(text_of(ln))]
    numbers = [ln for ln in lines if not is_eq(ln) and EQ_NUMBER_RE.match(text_of(ln))]
    if not eq or not rest:
        return [raw]

    def piece(group: List[Dict[str, Any]]) -> Dict[str, Any]:
        boxes = [ln.get("bbox", (0, 0, 0, 0)) for ln in group]
        bbox = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        return {**raw, "lines": group, "bbox": bbox}

    return [piece(eq + numbers), piece(rest)]


def _is_table_row(tb: TextBlock) -> bool:
    """
    Upright cells side by side with no equation among them: a table row.

    PyMuPDF merges everything on one baseline into one block, so an equation with its number "(1)"
    or an equation beside a second text column also arrive as "cells". Those keep a relation sign
    (=, ≤, →) in at least one cell; notation tables (x⁽ʲ⁾ | Vektor data ke j) do not.
    """
    if tb.row_cells < 2 or tb.italic_chars >= 0.3 * max(tb.total_chars, 1):
        return False
    cells = [c for c in tb.lines if not EQ_NUMBER_RE.match(c.strip())]
    if len(cells) < 2:
        return False
    return not any(any(c in RELATION_CHARS for c in cell) for cell in cells)


def _math_signals(tb: TextBlock) -> Tuple[bool, List[str]]:
    """
    Decide whether a text block is a displayed formula (not prose that merely
    contains a symbol). Returns (is_math, tags).
    """
    text = tb.text
    # "±7,2%" or "±Rp21 T" is an approximation sign in prose, not an operator.
    text = APPROX_RE.sub("", text)
    compact = text.replace(" ", "")
    n = max(len(compact), 1)
    long_words = LONG_WORD_RE.findall(text)
    if tb.total_chars and tb.mono_chars >= 0.6 * tb.total_chars:
        return False, []  # code listing, not mathematics
    math_glyphs = (
        tb.math_font_chars > 0
        or GREEK_RE.search(text)
        or any(c in SCRIPT_CHARS or c in STRONG_MATH_CHARS for c in compact)
    )
    if (
        not math_glyphs
        and tb.italic_chars < 0.3 * max(tb.total_chars, 1)
        and CODE_RE.search("\n".join(tb.lines))
    ):
        return False, []  # code typed in a body font
    if _is_table_row(tb):
        return False, []
    op_count = sum(1 for c in compact if c in OPERATOR_CHARS)
    strong = any(c in STRONG_MATH_CHARS for c in compact)
    greek = bool(GREEK_RE.search(text))
    scripts = any(c in SCRIPT_CHARS for c in compact)
    arrow = any(c in ARROW_CHARS for c in compact)
    letters = sum(1 for c in compact if c.isalpha())
    sentence_like = len(long_words) >= 4 or (len(long_words) >= 3 and text.rstrip().endswith((".", ":", ";")))

    tags: List[str] = []
    font_ratio = tb.math_font_chars / max(tb.total_chars, 1)
    if tb.math_font_chars >= 2 and (font_ratio >= 0.5 or not sentence_like):
        tags.append("math_font_equation_block")
    word_share = sum(len(w) for w in long_words) / n
    if (
        not sentence_like
        and len(long_words) <= 2
        and word_share < 0.35
        and (strong or "=" in compact or greek or scripts or arrow)
        and op_count >= 2
    ):
        tags.append("math_dense_block")
    # Displayed equation typed in an italic (math-style) font on its own short line,
    # e.g. Word/Docs exports: "P(semua benar) = (1−p)ᴺ". Words are allowed here.
    italic_ratio = tb.italic_chars / max(tb.total_chars, 1)
    rel_at = next((i for i, c in enumerate(text) if c in RELATION_CHARS), -1)
    short_lhs = rel_at == -1 or len(text[:rel_at].strip()) <= 30
    if (
        not CAPTION_RE.match(text)
        and short_lhs
        and len(tb.lines) <= 2
        and italic_ratio >= 0.6
        and len(text) <= 160
        and not text.rstrip().endswith((".", ":", ";", ","))
        and ("=" in compact or strong or arrow)
        and op_count >= 1
    ):
        tags.append("italic_display_equation")
    if tb.has_script_shift and (op_count >= 1 or strong) and len(long_words) <= 3:
        tags.append("sub_superscript_layout")
    if tags and "italic_display_equation" not in tags and letters > 0 and len(long_words) >= 6 and font_ratio < 0.5:
        # Long prose with a few math glyphs stays prose.
        return False, []
    return bool(tags), tags


def _is_math_fragment(tb: TextBlock) -> bool:
    """Short pieces that belong to a neighbouring formula: limits, numerators, 'dx'."""
    t = tb.text.replace(" ", "")
    if not t or len(t) > 16:
        return False
    if LONG_WORD_RE.search(tb.text):
        return False
    return bool(re.fullmatch(r"[0-9A-Za-zͰ-Ͽ∞πθ+\-−=*/^_().,|√∫∑∏≤≥<>±]+", t))


def _is_table_cell(tb: TextBlock, others: Sequence[TextBlock], fragment: bool) -> bool:
    """
    A one-line block sharing its row with separate short cells (a table row, not a display line).
    A block with a relation sign is an equation even inside a table, so it is never vetoed here.
    """
    if len(tb.lines) > 1:
        return False
    if not fragment and any(c in RELATION_CHARS for c in tb.text):
        return False
    h = tb.bbox[3] - tb.bbox[1]
    mates: List[TextBlock] = []
    for o in others:
        if o is tb:
            continue
        oy = min(tb.bbox[3], o.bbox[3]) - max(tb.bbox[1], o.bbox[1])
        if oy < 0.5 * min(h, o.bbox[3] - o.bbox[1]):
            continue
        gap = max(o.bbox[0] - tb.bbox[2], tb.bbox[0] - o.bbox[2])
        if gap > 1.5 * max(tb.line_height, 6.0):
            mates.append(o)
    if fragment:
        return len(mates) >= 2
    return any(len(o.lines) == 1 and len(o.text) <= 40 and LONG_WORD_RE.search(o.text) for o in mates)


def _fraction_bars(page: "fitz.Page") -> List[Tuple[float, float, float, float]]:
    bars: List[Tuple[float, float, float, float]] = []
    try:
        drawings = page.get_drawings()
    except Exception:
        return bars
    for d in drawings:
        r = d.get("rect")
        if r is None:
            continue
        if r.height <= 1.6 and 6.0 <= r.width <= 0.5 * page.rect.width:
            bars.append((r.x0, r.y0, r.x1, r.y1))
    return bars


def _cluster_math(
    candidates: List[Tuple[TextBlock, bool]],
    bars: List[Tuple[float, float, float, float]],
) -> List[Tuple[Tuple[float, float, float, float], List[TextBlock]]]:
    """
    Adjacent math-block merging. ``candidates`` are (block, is_core_math).
    Blocks are merged when they overlap horizontally (or are within one line
    height) and are vertically within 1.2x line height, or sit on both sides of
    a fraction bar. Clusters without a core math block are discarded.
    """
    items = [
        {"bbox": tb.bbox, "blocks": [tb], "core": core, "lh": tb.line_height}
        for tb, core in candidates
    ]

    def is_fraction_bar(bar: Tuple[float, float, float, float]) -> bool:
        above = below = None
        for tb, _ in candidates:
            b = tb.bbox
            lh = max(tb.line_height, 6.0)
            if min(b[2], bar[2]) - max(b[0], bar[0]) <= 0:
                continue
            if bar[1] - 1.5 * lh <= b[3] <= bar[1] + 2.0:
                above = b if above is None or (b[2] - b[0]) > (above[2] - above[0]) else above
            if bar[3] - 2.0 <= b[1] <= bar[3] + 1.5 * lh:
                below = b if below is None or (b[2] - b[0]) > (below[2] - below[0]) else below
        if above is None or below is None:
            return False
        widest = max(above[2] - above[0], below[2] - below[0])
        return (bar[2] - bar[0]) <= 1.6 * widest + 8.0

    for bar in [b for b in bars if is_fraction_bar(b)]:
        items.append({"bbox": bar, "blocks": [], "core": False, "lh": 2.0, "bar": True})

    def close(a: Dict[str, Any], b: Dict[str, Any]) -> bool:
        ab, bb = a["bbox"], b["bbox"]
        lh = max(a["lh"], b["lh"], 6.0)
        h_gap = max(bb[0] - ab[2], ab[0] - bb[2], 0.0)
        v_gap = max(bb[1] - ab[3], ab[1] - bb[3], 0.0)
        return h_gap <= lh and v_gap <= 1.2 * lh

    merged = True
    while merged:
        merged = False
        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                if close(items[i], items[j]):
                    a, b = items[i], items.pop(j)
                    a["bbox"] = _union(a["bbox"], b["bbox"])
                    a["blocks"] += b["blocks"]
                    a["core"] = a["core"] or b["core"]
                    a["lh"] = max(a["lh"], b["lh"])
                    a["has_bar"] = a.get("has_bar") or b.get("bar") or b.get("has_bar")
                    merged = True
                    break
            if merged:
                break

    out = []
    for it in items:
        if it["blocks"] and (it["core"] or (it.get("has_bar") and len(it["blocks"]) >= 2)):
            out.append((it["bbox"], sorted(it["blocks"], key=lambda b: (b.bbox[1], b.bbox[0]))))
    return out


def _table_rows(tab: Any, page: Optional["fitz.Page"] = None) -> Tuple[List[str], List[List[str]]]:
    """Extract headers/rows and fold wrapped continuation lines into the previous row."""
    raw: List[List[Optional[str]]]
    if page is not None and getattr(tab, "rows", None):
        raw = []
        for row in tab.rows:
            cells_raw: List[Optional[str]] = []
            for cell in row.cells:
                if cell is None:
                    cells_raw.append("")
                else:
                    cells_raw.append(page.get_text("text", clip=fitz.Rect(cell)))
            raw.append(cells_raw)
    else:
        raw = tab.extract() or []
    rows: List[List[str]] = []
    for r in raw:
        cells = [re.sub(r"\s+", " ", (c or "")).strip() for c in r]
        if not any(cells):
            continue
        filled = sum(1 for c in cells if c)
        if rows and filled <= max(1, len(cells) // 2) and len(cells) >= 2:
            prev = rows[-1]
            for k, c in enumerate(cells):
                if c:
                    joiner = "" if prev[k].endswith("-") else " "
                    prev[k] = (prev[k] + joiner + c).strip() if prev[k] else c
            continue
        rows.append(cells)
    if not rows:
        return [], []
    return rows[0], rows[1:]


def _valid_table(headers: List[str], rows: List[List[str]]) -> bool:
    if len(headers) < 2 or len(rows) < 1:
        return False
    cells = [c for r in rows for c in r]
    return bool(cells) and sum(1 for c in cells if c) / len(cells) >= 0.5


def _looks_tabular(raw_blocks: List[Dict[str, Any]], page: "fitz.Page") -> bool:
    """
    Cheap pre-check before the slow ``find_tables``: ruled grids (vector lines)
    or at least three text rows that each hold 3+ horizontally separate lines.
    """
    try:
        thin = [d for d in page.get_drawings() if d.get("rect") is not None]
        if sum(1 for d in thin if min(d["rect"].width, d["rect"].height) <= 2) >= 6:
            return True
    except Exception:
        pass
    rows: Dict[int, int] = defaultdict(int)
    for b in raw_blocks:
        for ln in b.get("lines", []):
            if "".join(sp.get("text", "") for sp in ln.get("spans", [])).strip():
                lb = ln["bbox"]
                rows[round((lb[1] + lb[3]) / 2 / 4)] += 1
    return sum(1 for n in rows.values() if n >= 3) >= 3


def _page_images(page: "fitz.Page") -> List[Tuple[Tuple[float, float, float, float], int]]:
    """(bbox, xref) for every placed image. Avoids get_image_info(xrefs=True), which md5-hashes pixels."""
    out: List[Tuple[Tuple[float, float, float, float], int]] = []
    seen: Set[Tuple[Any, ...]] = set()
    try:
        for img in page.get_images(full=True):
            for r in page.get_image_rects(img[0]):
                # get_image_rects matches by content, so identical images under different xrefs
                # each return every placement: keep one entry per placement and pixel size.
                key = (round(r.x0, 1), round(r.y0, 1), round(r.x1, 1), round(r.y1, 1), img[2], img[3])
                if key in seen:
                    continue
                seen.add(key)
                if r.width > 1 and r.height > 1:
                    out.append(((r.x0, r.y0, r.x1, r.y1), img[0]))
        if not out:  # inline images have no xref
            for info in page.get_image_info():
                b = info.get("bbox", (0, 0, 0, 0))
                if (b[2] - b[0]) > 1 and (b[3] - b[1]) > 1:
                    out.append((tuple(b), 0))  # type: ignore[arg-type]
    except Exception as exc:
        logger.debug(f"image listing failed: {exc}")
    return out


def _image_bytes(doc: "fitz.Document", xref: int, page: "fitz.Page", bbox: Sequence[float]) -> bytes:
    """Original image bytes for a crop; falls back to rendering the placed area."""
    if xref:
        try:
            info = doc.extract_image(xref)
            if not info.get("smask"):
                return info["image"]
            # A PDF stores transparency as a separate mask; without it the clear parts come out black.
            with Image.open(io.BytesIO(info["image"])) as img, Image.open(
                io.BytesIO(doc.extract_image(info["smask"])["image"])
            ) as mask:
                on_white = Image.new("RGB", img.size, "white")
                on_white.paste(img.convert("RGB"), mask=mask.convert("L").resize(img.size))
            buf = io.BytesIO()
            on_white.save(buf, format="PNG")
            return buf.getvalue()
        except Exception:
            pass
    return _render_png(page, bbox)


FIG_SCALE = 0.5
FIG_CELL = 8  # px at 0.5 scale = 16 pt


def _edge_grid(page: "fitz.Page") -> np.ndarray:
    """Boolean grid (16 pt cells) of edge-dense areas on a low-resolution render."""
    pix = page.get_pixmap(matrix=fitz.Matrix(FIG_SCALE, FIG_SCALE), colorspace=fitz.csGRAY, alpha=False)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width).astype(np.int16)
    gx = np.abs(np.diff(img, axis=1))[:-1, :]
    gy = np.abs(np.diff(img, axis=0))[:, :-1]
    edges = (np.maximum(gx, gy) > 40).astype(np.uint8)
    cell = FIG_CELL
    gh, gw = edges.shape[0] // cell, edges.shape[1] // cell
    if gh == 0 or gw == 0:
        return np.zeros((0, 0), dtype=bool)
    dens = edges[: gh * cell, : gw * cell].reshape(gh, cell, gw, cell).mean(axis=(1, 3))
    return dens > 0.04


def _figure_regions(
    page: "fitz.Page",
    grid: np.ndarray,
    text_boxes: List[Tuple[float, float, float, float]],
    template: Optional[np.ndarray] = None,
    min_area_ratio: float = 0.06,
) -> List[Tuple[float, float, float, float]]:
    """
    Locate figure areas inside a full-page render: edge-dense regions that no
    text block covers and that are not part of the deck template (header bar,
    logo, footer) shared by most pages.
    """
    scale, cell = FIG_SCALE, FIG_CELL
    active = grid.copy()
    gh, gw = active.shape
    if gh == 0 or gw == 0:
        return []
    if template is not None and template.shape == active.shape:
        active &= ~template

    pad = 4.0
    for (x0, y0, x1, y1) in text_boxes:
        cx0 = int(max((x0 - pad) * scale // cell, 0))
        cy0 = int(max((y0 - pad) * scale // cell, 0))
        cx1 = int(min((x1 + pad) * scale // cell + 1, gw))
        cy1 = int(min((y1 + pad) * scale // cell + 1, gh))
        active[cy0:cy1, cx0:cx1] = False
    # Close 1-cell gaps so a diagram's boxes and arrows form one component.
    grown = active.copy()
    grown[1:, :] |= active[:-1, :]
    grown[:-1, :] |= active[1:, :]
    grown[:, 1:] |= active[:, :-1]
    grown[:, :-1] |= active[:, 1:]

    seen = np.zeros_like(grown, dtype=bool)
    regions: List[Tuple[float, float, float, float]] = []
    pw, ph = page.rect.width, page.rect.height
    for sy in range(gh):
        for sx in range(gw):
            if not grown[sy, sx] or seen[sy, sx]:
                continue
            stack = [(sy, sx)]
            seen[sy, sx] = True
            ys, xs, hits = [], [], 0
            while stack:
                y, x = stack.pop()
                ys.append(y)
                xs.append(x)
                hits += int(active[y, x])
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= ny < gh and 0 <= nx < gw and grown[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
            to_pt = cell / scale
            x0, y0 = min(xs) * to_pt, min(ys) * to_pt
            x1, y1 = (max(xs) + 1) * to_pt, (max(ys) + 1) * to_pt
            area_ratio = ((x1 - x0) * (y1 - y0)) / (pw * ph)
            fill = hits / max(len(ys), 1)
            if area_ratio >= min_area_ratio and hits >= 12 and fill >= 0.35 and (x1 - x0) >= 80 and (y1 - y0) >= 72:
                regions.append((max(x0, 0.0), max(y0, 0.0), min(x1, pw), min(y1, ph)))
    return regions


# ------------------------------------------------------------------ struct tree


@dataclass
class StructInfo:
    alts_by_page: Dict[int, List[str]] = field(default_factory=lambda: defaultdict(list))
    heading_pages: Set[int] = field(default_factory=set)
    tagged: bool = False


def _read_struct_tree(doc: "fitz.Document") -> StructInfo:
    """Map /Alt texts and heading tags to the pages they belong to (per page, not global)."""
    info = StructInfo()
    try:
        cat = doc.pdf_catalog()
        if not cat or doc.xref_get_key(cat, "StructTreeRoot")[0] == "null":
            return info
        info.tagged = True
        page_of_xref = {doc[i].xref: i + 1 for i in range(len(doc))}
        for xref in range(1, doc.xref_length()):
            try:
                s_type, s_val = doc.xref_get_key(xref, "S")
                if s_type != "name":
                    continue
                pg_type, pg_val = doc.xref_get_key(xref, "Pg")
                page_num = None
                if pg_type == "xref":
                    page_num = page_of_xref.get(int(pg_val.split()[0]))
                if page_num is None:
                    continue
                tag = s_val.lstrip("/")
                if re.fullmatch(r"H\d?|Title", tag):
                    info.heading_pages.add(page_num)
                alt_type, alt_val = doc.xref_get_key(xref, "Alt")
                if alt_type == "string" and alt_val.strip() and tag in ("Figure", "Formula", "Form"):
                    info.alts_by_page[page_num].append(alt_val.strip())
            except Exception:
                continue
    except Exception:
        return info
    return info


# ------------------------------------------------------------------ main entry


def _is_table_like_title_candidate(
    tb: TextBlock,
    blocks: Sequence[TextBlock],
    table_boxes: Sequence[Tuple[float, float, float, float]],
) -> bool:
    """True when ``tb`` belongs to a detected table or looks like a table header/row/cell."""
    if any(_rect_overlap_ratio(tb.bbox, tbx) >= 0.6 for tbx in table_boxes):
        return True
    if tb.row_cells >= 2 or _is_table_row(tb):
        return True
    if _is_table_cell(tb, blocks, fragment=False):
        return True
    h = max(tb.bbox[3] - tb.bbox[1], 1.0)
    mates: List[TextBlock] = []
    for o in blocks:
        if o is tb:
            continue
        oh = max(o.bbox[3] - o.bbox[1], 1.0)
        oy = min(tb.bbox[3], o.bbox[3]) - max(tb.bbox[1], o.bbox[1])
        if oy < 0.4 * min(h, oh):
            continue
        gap = max(o.bbox[0] - tb.bbox[2], tb.bbox[0] - o.bbox[2])
        if gap >= max(12.0, 1.5 * max(tb.line_height, 6.0)) and len(o.text) <= 80:
            mates.append(o)
    if len(mates) >= 2:
        return True
    if mates:
        below = [o for o in blocks if o is not tb and tb.bbox[3] - 2.0 <= o.bbox[1] <= tb.bbox[3] + 150.0]
        def _col_aligned(col_tb: TextBlock) -> bool:
            for o in below:
                ox = min(col_tb.bbox[2], o.bbox[2]) - max(col_tb.bbox[0], o.bbox[0])
                if ox > 0 or abs(o.bbox[0] - col_tb.bbox[0]) <= 24.0:
                    return True
            return False
        if _col_aligned(tb) and any(_col_aligned(m) for m in mates):
            return True
    return False


def _title_from_blocks(
    blocks: List[TextBlock],
    ph: float,
    body_size: float = 12.0,
    page_num: int = 1,
    table_boxes: Sequence[Tuple[float, float, float, float]] = (),
) -> Optional[TextBlock]:
    """Short heading-like block in the top band of the page, preferring larger or bold text."""
    if page_num == 1:
        max_y = 0.55 * ph
    elif len(blocks) <= 2:
        max_y = 0.60 * ph
    else:
        max_y = 0.42 * ph
    cands: List[Tuple[TextBlock, bool]] = []
    for tb in blocks:
        if tb.bbox[1] > max_y:
            continue
        if _is_table_like_title_candidate(tb, blocks, table_boxes):
            continue
        big_lines = tb.big_lines()
        big = _join_lines(big_lines)
        if not big or len(big) > 120 or len(big_lines) > 3:
            continue
        if BULLET_OR_LIST_RE.match(big):
            continue
        other_sizes = sorted(o.max_size for o in blocks if o is not tb)
        if other_sizes:
            other_body = other_sizes[(len(other_sizes) - 1) // 2]
            is_larger = tb.max_size >= 1.2 * other_body
            is_slightly_larger = tb.max_size >= 1.15 * other_body
        else:
            other_body = 12.0
            is_larger = tb.max_size >= 18.0
            is_slightly_larger = is_larger
        is_styled = tb.bold or is_larger
        if NUMBERED_LIST_RE.match(big):
            # Allow numbered section headings like "15. Ringkasan" or "1. ENERGY MATAHARI" when
            # clearly display/heading sized; reject ordinary numbered list items ("1. Apa...?").
            if (tb.max_size < 1.2 * other_body and tb.max_size < 16.0) or big.rstrip().endswith((".", "?", ";")):
                continue
        if STAT_CALLOUT_RE.match(big):
            continue
        words = re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ]{3,}", big)
        long_words = LONG_WORD_RE.findall(big)
        if len(words) < 2 and not (len(long_words) >= 1 and is_styled):
            continue
        if tb.total_chars and tb.mono_chars >= 0.6 * tb.total_chars:
            continue
        if tb.italic_chars < 0.3 * max(tb.total_chars, 1) and CODE_RE.search("\n".join(tb.lines)):
            continue
        if tb.anomalies or _math_signals(tb)[0]:
            continue  # an equation (or corrupted math) is never the page title
        cands.append((tb, is_slightly_larger))
    if not cands:
        return None
    cands.sort(
        key=lambda item: (
            not (item[0].bold or item[1]),
            -round(item[0].max_size, 0),
            not item[0].bold,
            item[0].bbox[1],
        )
    )
    return cands[0][0]

def _is_subheading(tb: TextBlock, body_size: float) -> bool:
    t = tb.text
    if len(t) > 70 or len(tb.lines) > 2 or t.endswith((".", ",", ";")):
        return False
    letters = [c for c in t if c.isalpha()]
    upper = bool(letters) and sum(1 for c in letters if c.isupper()) / len(letters) >= 0.8
    return (upper and len(letters) >= 3) or tb.bold or tb.max_size >= 1.2 * body_size


def inspect_pdf(file_bytes: bytes, document_id: str) -> InspectionResult:
    """Inspect a .pdf binary buffer using PyMuPDF and produce AST + diagnostic issues."""
    if not file_bytes:
        raise ValueError("Invalid PDF document: file is damaged or incomplete")
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError("Invalid PDF document: file is damaged or incomplete") from exc

    with doc:
        if doc.needs_pass or doc.is_encrypted:
            raise ValueError("PDF is password-protected")
        try:
            return _inspect_pdf_doc(doc, document_id)
        except ValueError:
            raise
        except (RuntimeError, fitz.FileDataError, fitz.EmptyFileError) as exc:
            raise ValueError("Invalid PDF document: file is damaged or incomplete") from exc


def _inspect_pdf_doc(doc: "fitz.Document", document_id: str) -> InspectionResult:
        total_pages = len(doc)
        if total_pages <= 0:
            raise ValueError("Invalid PDF document: file is damaged or incomplete")
        struct = _read_struct_tree(doc)

        # Pass 1: cross-page image hashes (template ornaments) and repeated text (running footers)
        xref_hash_cache: Dict[int, str] = {}
        page_images: Dict[int, List[Tuple[Tuple[float, float, float, float], int]]] = {}
        hash_page_occ: Dict[str, Set[int]] = defaultdict(set)
        hash_bboxes: Dict[str, List[Tuple[float, float, float, float]]] = defaultdict(list)
        text_occ: Counter = Counter()
        band_digit_occ: Counter = Counter()
        page_dicts: List[Dict[str, Any]] = []
        render_grids: Dict[int, np.ndarray] = {}

        for p_idx in range(total_pages):
            page = doc[p_idx]
            pw = max(page.rect.width, 1.0)
            ph = max(page.rect.height, 1.0)
            td = page.get_text("dict", flags=TEXT_FLAGS)
            _fix_tracked_lines(page, td)
            page_dicts.append(td)
            seen_keys: Set[Tuple[str, int, int]] = set()
            seen_band_keys: Set[Tuple[str, int]] = set()
            for blk in td.get("blocks", []):
                if blk.get("type") != 0:
                    continue
                t = re.sub(r"\s+", " ", " ".join(
                    "".join(sp.get("text", "") for sp in ln.get("spans", [])) for ln in blk.get("lines", [])
                )).strip()
                if t:
                    b = blk["bbox"]
                    seen_keys.add((t, round(b[0] / pw * 50), round(b[1] / ph * 50)))
                    if _in_margin_band(b, ph, 0.10):
                        seen_band_keys.add((_norm_digits(t), round(b[1] / ph * 50)))
            text_occ.update(seen_keys)
            band_digit_occ.update(seen_band_keys)

            page_images[p_idx] = _page_images(page)
            for bbox, xref in page_images[p_idx]:
                if (bbox[2] - bbox[0]) >= 0.92 * pw and (bbox[3] - bbox[1]) >= 0.92 * ph and p_idx not in render_grids:
                    render_grids[p_idx] = _edge_grid(page)
                if xref and xref not in xref_hash_cache:
                    try:
                        xref_hash_cache[xref] = hashlib.sha256(doc.xref_stream_raw(xref)).hexdigest()
                    except Exception:
                        continue
                h = xref_hash_cache.get(xref)
                if h:
                    hash_page_occ[h].add(p_idx + 1)
                    hash_bboxes[h].append((bbox[0] / pw, bbox[1] / ph, bbox[2] / pw, bbox[3] / ph))

        repeated_hashes: Set[str] = set()
        decorative_issue_by_hash: Dict[str, IssueDraft] = {}  # one issue per repeated ornament
        running_text: Set[Tuple[str, int, int]] = set()
        running_band_text: Set[Tuple[str, int]] = set()
        if total_pages >= 4:
            for h, pages_set in hash_page_occ.items():
                if len(pages_set) / total_pages >= 0.5:
                    boxes = hash_bboxes[h]
                    x0s = [b[0] for b in boxes]
                    y0s = [b[1] for b in boxes]
                    if (max(x0s) - min(x0s)) <= 0.08 and (max(y0s) - min(y0s)) <= 0.08:
                        repeated_hashes.add(h)
            running_text = {k for k, c in text_occ.items() if c / total_pages >= 0.5}
            running_band_text = {k for k, c in band_digit_occ.items() if c / total_pages >= 0.5}
        elif total_pages == 3:
            running_band_text = {k for k, c in band_digit_occ.items() if c >= 3}

        # Deck template (header bar, logo, footer nav): edge cells shared by most page renders.
        template_grid: Optional[np.ndarray] = None
        shapes = Counter(g.shape for g in render_grids.values())
        if shapes and len(render_grids) >= 4:
            shape, n = shapes.most_common(1)[0]
            if n >= 4:
                stack = np.stack([g for g in render_grids.values() if g.shape == shape]).astype(np.float32)
                template_grid = stack.mean(axis=0) >= 0.6

        # Pass 2
        slides_ast: List[SlideDocument] = []
        issues: List[IssueDraft] = []
        unique_hashes_seen: Set[str] = set()
        stats = InspectionStats(total_slides=total_pages)
        diag = DiagnosticCounts()

        for p_idx in range(total_pages):
            page_num = p_idx + 1
            page = doc[p_idx]
            pw = max(page.rect.width, 1.0)
            ph = max(page.rect.height, 1.0)
            page_area = pw * ph
            raw_blocks = [b for b in page_dicts[p_idx].get("blocks", []) if b.get("type") == 0]

            invisible_text = False
            try:
                traces = page.get_texttrace()
                if traces:
                    invisible_text = sum(1 for t in traces if t.get("type") == INVISIBLE_TEXT) >= 0.8 * len(traces)
            except Exception:
                pass

            tblocks: List[Tuple[TextBlock, Dict[str, Any]]] = []
            for rb in (piece for raw_b in raw_blocks for piece in _split_row_block(raw_b)):
                tb = _to_text_block(rb)
                if tb is None:
                    continue
                key = (re.sub(r"\s+", " ", tb.text), round(tb.bbox[0] / pw * 50), round(tb.bbox[1] / ph * 50))
                if key in running_text:
                    continue  # running header/footer/navigation: a PDF artifact, not content
                if _in_margin_band(tb.bbox, ph, 0.10):
                    band_key = (_norm_digits(tb.text), round(tb.bbox[1] / ph * 50))
                    if band_key in running_band_text:
                        continue  # numbered running header/footer: a PDF artifact, not content
                if _is_page_number_artifact(tb.text, tb.bbox, ph):
                    continue  # standalone edge page number: a PDF artifact, not content
                tblocks.append((tb, rb))
            total_text_chars = sum(len(tb.text) for tb, _ in tblocks)
            sizes = sorted(tb.max_size for tb, _ in tblocks)
            body_size = sizes[len(sizes) // 2] if sizes else 12.0

            # --- Detect tables first so table headers/cells cannot be chosen as the page title
            table_boxes: List[Tuple[float, float, float, float]] = []
            detected_tables: List[Tuple[Tuple[float, float, float, float], List[str], List[List[str]]]] = []
            try:
                if _looks_tabular(raw_blocks, page):
                    found = page.find_tables(
                        vertical_strategy="lines_strict",
                        horizontal_strategy="lines_strict",
                    ).tables
                    for tab in found:
                        headers, rows = _table_rows(tab, page)
                        if not _valid_table(headers, rows):
                            continue
                        tbx = tuple(tab.bbox)  # type: ignore[arg-type]
                        table_boxes.append(tbx)
                        detected_tables.append((tbx, headers, rows))
            except Exception as exc:
                logger.debug(f"find_tables failed on page {page_num}: {exc}")

            title_tb = _title_from_blocks([tb for tb, _ in tblocks], ph, body_size, page_num, table_boxes)
            idx_of = {id(tb): i for i, (tb, _) in enumerate(tblocks)}
            title_candidate = title_tb.big_text()[:200] if title_tb else None
            title_remainder = ""
            if title_tb is not None and title_candidate:
                non_big = title_tb.non_big_text()
                if non_big:
                    title_remainder = non_big
                elif len(title_tb.text) > len(title_candidate) and title_tb.text.startswith(title_candidate):
                    title_remainder = title_tb.text[len(title_candidate):].strip()
            # A title set clearly larger than the rest of the page is trusted as the heading;
            # only ambiguous pages go to review.
            other_sizes = sorted(tb.max_size for tb, _ in tblocks if tb is not title_tb)
            ref_size = other_sizes[len(other_sizes) // 2] if other_sizes else 12.0
            confident_title = bool(
                title_tb is not None
                and title_candidate
                and len(title_candidate) <= 120
                and title_tb.max_size >= 1.25 * ref_size
            )
            # Page that is one big picture (scan, slide exported as image): a single
            # image_only_slide issue covers its title, alt text and OCR text at once.
            page_cov = max(
                (((b[2] - b[0]) * (b[3] - b[1])) / page_area for b, _ in page_images[p_idx]),
                default=0.0,
            )
            image_only_page = total_text_chars < 15 and page_cov > 0.3
            page_context = title_candidate or (tblocks[0][0].text[:140] if tblocks else f"Page {page_num}")

            slide_has_issues = False
            # Reading order: text blocks keep the PDF content-stream order (handles columns);
            # tables, figures and images slot in before the first text block below their top edge.
            blocks: List[Tuple[float, float, SlideBlock]] = []  # (order, tiebreak, block)

            def order_at(y0: float) -> float:
                for tb_o, _ in tblocks:
                    if tb_o.bbox[1] >= y0 - 2.0 and tb_o is not title_tb:
                        return idx_of[id(tb_o)] - 0.5
                return float(len(tblocks))
            figure_counter = 0

            def add_issue(issue: IssueDraft) -> None:
                nonlocal slide_has_issues
                slide_has_issues = True
                issues.append(issue)
                if issue.diagnostic_status == "corrupted":
                    diag.corrupted += 1
                else:
                    diag.needs_fix += 1

            # --- Title / heading audit
            has_tagged_heading = page_num in struct.heading_pages
            if image_only_page:
                stats.missing_titles += 1  # still untitled; the image_only_slide issue covers the fix
            elif (has_tagged_heading or confident_title) and title_candidate:
                diag.clean += 1
            else:
                stats.missing_titles += 1
                add_issue(
                    IssueDraft(
                        element_id=f"p{page_num}-title",
                        page_number=page_num,
                        issue_type="missing_title",
                        wcag_ref="2.4.6",
                        extraction_origin="heuristic_candidate",
                        region_meta={"page_number": page_num},
                        context_text=page_context,
                        draft_heading=title_candidate or f"Page {page_num}",
                        confidence_score=0.8 if title_candidate else 0.5,
                        diagnostic_status="needs_fix",
                    )
                )
            blocks.append((-2.0, 0.0, SlideBlock(
                element_id=f"p{page_num}-title",
                block_type="heading",
                text=title_candidate or f"Page {page_num}",
            )))

            # --- Tables
            for t_i, (tbx, headers, rows) in enumerate(detected_tables, start=1):
                blocks.append((order_at(tbx[1]), tbx[0], SlideBlock(
                    element_id=f"p{page_num}-table-{t_i}",
                    block_type="table",
                    headers=headers,
                    rows=rows,
                )))
                diag.clean += 1

            # --- Text: corrupted glyphs, formulas, sub-headings, paragraphs
            bars = _fraction_bars(page)
            math_cands: List[Tuple[TextBlock, bool]] = []
            corrupted_blocks: List[TextBlock] = []
            prose: List[TextBlock] = []
            for tb, _rb in tblocks:
                if tb is title_tb:
                    continue
                if any(_rect_overlap_ratio(tb.bbox, tbx) >= 0.6 for tbx in table_boxes):
                    continue
                if tb.anomalies:
                    corrupted_blocks.append(tb)
                    continue
                is_math, _tags = _math_signals(tb)
                page_blocks = [t for t, _ in tblocks]
                if is_math and not _is_table_cell(tb, page_blocks, fragment=False):
                    math_cands.append((tb, True))
                elif (
                    not is_math
                    and not _is_table_row(tb)
                    and _is_math_fragment(tb)
                    and not _is_table_cell(tb, page_blocks, fragment=True)
                ):
                    math_cands.append((tb, False))
                else:
                    prose.append(tb)

            clusters = _cluster_math(math_cands, bars)
            clustered_ids = {id(b) for _, members in clusters for b in members}
            # Fragments that did not join a formula are ordinary text.
            prose += [tb for tb, core in math_cands if not core and id(tb) not in clustered_ids]

            # Corrupted glyph blocks swallow adjacent math fragments too.
            corrupted_clusters = _cluster_math([(tb, True) for tb in corrupted_blocks], bars)
            all_regions: List[Tuple[str, Tuple[float, float, float, float], List[TextBlock]]] = (
                [("corrupted", bb, mem) for bb, mem in corrupted_clusters]
                + [("needs_fix", bb, mem) for bb, mem in clusters]
            )

            math_counter = 0
            for status, bbox, members in sorted(all_regions, key=lambda r: (r[1][1], r[1][0])):
                math_counter += 1
                eid = f"p{page_num}-math-{math_counter}"
                lh = max(m.line_height for m in members)
                pad = min(16.0, max(14.0, 0.9 * lh))
                clip = fitz.Rect(
                    max(0.0, bbox[0] - pad), max(0.0, bbox[1] - pad),
                    min(pw, bbox[2] + pad), min(ph, bbox[3] + pad),
                )
                png_bytes = _render_png(page, clip, 3.0)
                anomalies = sorted({a for m in members for a in m.anomalies}) or sorted(
                    {t for m in members for t in _math_signals(m)[1]} or {"merged_math_fragments"}
                )
                preview = " ".join(m.text for m in members)[:200]
                stats.bitmap_formulas += 1
                blocks.append((min(idx_of[id(m)] for m in members), 0.0, SlideBlock(element_id=eid, block_type="math_block", latex=None)))
                add_issue(
                    IssueDraft(
                        element_id=eid,
                        page_number=page_num,
                        issue_type="formula_bitmap",
                        wcag_ref="1.3.1",
                        extraction_origin="vision_llm_draft",
                        region_meta={
                            "bbox": [round(v, 2) for v in bbox],
                            "corrupted_glyphs": anomalies,
                            "raw_text_preview": preview,
                            "merged_blocks": len(members),
                            "crop_padding_pt": round(pad, 1),
                            "is_inline": False,
                            "display_mode": "block",
                            "complexity": "expression",
                        },
                        image_sha256=hashlib.sha256(png_bytes).hexdigest(),
                        quality_note=",".join(anomalies),
                        context_text=page_context,
                        crop_image_base64=_encode_png_bytes(png_bytes),
                        confidence_score=0.0,
                        diagnostic_status=status,  # type: ignore[arg-type]
                    )
                )

            para_counter = 0
            sub_counter = 0
            if title_tb is not None and title_remainder:
                para_counter += 1
                blocks.append((idx_of[id(title_tb)], 0.0, SlideBlock(
                    element_id=f"p{page_num}-p-{para_counter}", block_type="paragraph", text=title_remainder,
                )))
                diag.clean += 1
            for tb in prose:
                if _is_subheading(tb, body_size):
                    sub_counter += 1
                    blocks.append((idx_of[id(tb)], 0.0, SlideBlock(
                        element_id=f"p{page_num}-h-{sub_counter}", block_type="heading", text=tb.text,
                    )))
                else:
                    parts = split_list_lines(tb.lines)
                    if not any(part.info for part in parts):
                        parts = [TextPart(tb.text)]
                    for sub_order, part in enumerate(parts):
                        para_counter += 1
                        blocks.append((idx_of[id(tb)], sub_order / 1000.0, SlideBlock(
                            element_id=f"p{page_num}-p-{para_counter}",
                            block_type="paragraph",
                            text=_join_lines(part.text.split("\n")),
                            **(part.info.block_fields() if part.info else {}),
                        )))
                diag.clean += 1

            # --- Images
            page_alts = list(struct.alts_by_page.get(page_num, []))
            max_img_coverage = 0.0
            non_dec_images = 0
            image_only_alt = 0  # pictures on a scanned page, settled by its image_only_slide issue
            pic_counter = 0
            for bbox, xref in page_images[p_idx]:
                bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
                coverage = (bw * bh) / page_area
                max_img_coverage = max(max_img_coverage, coverage)
                pic_counter += 1
                eid = f"p{page_num}-pic-{pic_counter}"
                img_hash = xref_hash_cache.get(xref) or ""
                raw_img: Optional[bytes] = None
                if not img_hash:
                    raw_img = _render_png(page, bbox)
                    img_hash = hashlib.sha256(raw_img).hexdigest()
                unique_hashes_seen.add(img_hash)
                stats.total_images += 1

                full_page = bw >= 0.92 * pw and bh >= 0.92 * ph
                if image_only_page:
                    # Described by the page-level OCR draft, not one alt issue per picture,
                    # but still an image without alt text in the stats.
                    stats.missing_alt += 1
                    image_only_alt += 1
                    blocks.append((order_at(bbox[1]), bbox[0], SlideBlock(
                        element_id=eid, block_type="image", is_decorative=False, image_sha256=img_hash,
                    )))
                    continue
                if full_page and total_text_chars >= 15:
                    # Slide/page render behind a real or OCR text layer: its text is already
                    # in the document, so the render itself is decorative.
                    stats.decorative_images += 1
                    diag.clean += 1
                    blocks.append((-1.0, 0.0, SlideBlock(
                        element_id=eid, block_type="image", is_decorative=True, image_sha256=img_hash,
                    )))
                    if invisible_text:
                        text_boxes = [tuple(b["bbox"]) for b in raw_blocks] + table_boxes
                        grid = render_grids.get(p_idx)
                        if grid is None:
                            grid = _edge_grid(page)
                        for region in _figure_regions(page, grid, text_boxes, template_grid):
                            figure_counter += 1
                            fid = f"p{page_num}-fig-{figure_counter}"
                            fpng = _render_png(page, region)
                            fhash = hashlib.sha256(fpng).hexdigest()
                            non_dec_images += 1
                            stats.total_images += 1
                            stats.missing_alt += 1
                            blocks.append((order_at(region[1]), region[0], SlideBlock(
                                element_id=fid, block_type="image", image_sha256=fhash,
                            )))
                            add_issue(
                                IssueDraft(
                                    element_id=fid,
                                    page_number=page_num,
                                    issue_type="missing_alt",
                                    wcag_ref="1.1.1",
                                    extraction_origin="vision_llm_draft",
                                    region_meta={
                                        "bbox": [round(v, 2) for v in region],
                                        "source": "figure_region_in_page_render",
                                    },
                                    image_sha256=fhash,
                                    context_text=page_context,
                                    crop_image_base64=_encode_png_bytes(fpng),
                                    confidence_score=0.0,
                                    diagnostic_status="needs_fix",
                                )
                            )
                    continue

                dec_reasons: List[str] = []
                if full_page:
                    dec_reasons.append("full_page_background")
                if bw < 20 and bh < 20:
                    dec_reasons.append("tiny_icon")
                if img_hash in repeated_hashes:
                    dec_reasons.append("repeated_template_ornament")
                suggested_dec = bool(dec_reasons)
                if suggested_dec:
                    stats.suggested_decorative_images += 1
                else:
                    non_dec_images += 1

                alt_text = page_alts.pop(0) if (page_alts and not suggested_dec) else None
                blocks.append((order_at(bbox[1]), bbox[0], SlideBlock(
                    element_id=eid, block_type="image", is_decorative=False,
                    image_sha256=img_hash, alt_text=alt_text,
                )))
                if alt_text and len(alt_text) <= 100:
                    diag.clean += 1
                    continue
                if suggested_dec and not alt_text and img_hash and img_hash in decorative_issue_by_hash:
                    # Same ornament as an earlier page: one "mark decorative" covers every copy.
                    first = decorative_issue_by_hash[img_hash]
                    first.region_meta["occurrences"] = int(first.region_meta.get("occurrences", 1)) + 1
                    first.region_meta.setdefault("other_slides", []).append(page_num)
                    diag.needs_fix += 1
                    stats.missing_alt += 1
                    continue

                stats.missing_alt += 1
                notes = []
                if suggested_dec:
                    notes.append("suggested_decorative:" + ",".join(dec_reasons))
                if alt_text:
                    notes.append("linear_alt_over_100_chars")
                add_issue(
                    IssueDraft(
                        element_id=eid,
                        page_number=page_num,
                        issue_type="missing_alt",
                        wcag_ref="1.1.1",
                        extraction_origin="vision_llm_draft",
                        region_meta={
                            "bbox": [round(v, 2) for v in bbox],
                            "xref": xref,
                            **({"original_descr": alt_text} if alt_text else {}),
                        },
                        image_sha256=img_hash,
                        suggested_decorative=suggested_dec,
                        quality_note=";".join(notes) or None,
                        context_text=page_context,
                        crop_image_base64=_encode_png_bytes(raw_img or _image_bytes(doc, xref, page, bbox)),
                        confidence_score=0.0,
                        diagnostic_status="corrupted" if alt_text else "needs_fix",
                    )
                )
                if suggested_dec and not alt_text and img_hash:
                    decorative_issue_by_hash[img_hash] = issues[-1]

            # --- Scanned / image-only page
            if image_only_page:
                stats.image_only_slides += 1
                full_pix = _render_page_jpeg(page)
                add_issue(
                    IssueDraft(
                        element_id=f"p{page_num}-image-only",
                        page_number=page_num,
                        issue_type="image_only_slide",
                        wcag_ref="1.1.1",
                        extraction_origin="vision_llm_draft",
                        region_meta={
                            "text_chars": total_text_chars,
                            "coverage": round(max_img_coverage, 2),
                            # The page's pictures and its title (counted untitled above).
                            "checks": {"equations": 0, "images": image_only_alt, "titles": 1},
                        },
                        image_sha256=hashlib.sha256(full_pix).hexdigest(),
                        quality_note="scanned_page_without_text_layer",
                        context_text=page_context,
                        crop_image_base64="data:image/jpeg;base64," + base64.b64encode(full_pix).decode("ascii"),
                        diagnostic_status="corrupted",
                    )
                )

            if slide_has_issues:
                stats.slides_with_issues += 1

            blocks.sort(key=lambda item: (item[0], item[1]))
            slides_ast.append(
                SlideDocument(
                    slide_index=page_num,
                    has_semantic_title=has_tagged_heading,
                    title_text=title_candidate if (has_tagged_heading or confident_title) else None,
                    title_candidate=title_candidate,
                    blocks=[b for _, _, b in blocks],
                    has_issues=slide_has_issues,
                )
            )

        stats.unique_image_hashes = len(unique_hashes_seen)
        stats.diagnostics = diag
        # Same definition as the web app (schemas.readiness_from_stats). Tables and corrupted
        # text stay visible as issues and in stats.diagnostics.
        readiness = readiness_from_stats(stats, total_pages)
        assign_checks(issues)

        return InspectionResult(
            document_id=document_id,
            file_type="pdf",
            total_slides=total_pages,
            readiness_score_initial=readiness,
            issues_detected=len(issues),
            stats=stats,
            slides=slides_ast,
            issues=issues,
        )
