"""
Deterministic OpenXML (.pptx) Structural Inspector & AST Extractor.

Implements EqualDoc SSOT Section 11.1 & ADR-003:
- Parses presentation.xml for canonical slide order & canvas dimensions.
- Strictly excludes <mc:Fallback> to prevent duplicate equations/text.
- Traverses <p:grpSp> recursively in visual reading order.
- Converts <m:oMath> / <m:oMathPara> deterministically via omml_to_latex.
- Deduplicates images via SHA-256 and detects decorative candidates.
- Extracts native <a:tbl> tables and flags <c:chart> elements (P1-01 ready).
"""

from __future__ import annotations

import base64
import hashlib
import io
import logging
import posixpath
import re
import zipfile
from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Set, Tuple
from lxml import etree
from PIL import Image

from schemas import (
    assign_checks,
    readiness_from_stats,
    InspectionResult,
    InspectionStats,
    IssueDraft,
    SlideBlock,
    SlideDocument,
)
from parsers.charts import chart_table, chart_title
from parsers.lists import ListInfo, TextPart, autonumber_marker, split_list_lines
from parsers.omml_to_latex import classify_formula_complexity, omml_to_latex

logger = logging.getLogger("equadoc-worker.pptx")

NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "m": "http://schemas.openxmlformats.org/officeDocument/2006/math",
    "mc": "http://schemas.openxmlformats.org/markup-compatibility/2006",
    "a14": "http://schemas.microsoft.com/office/drawing/2010/main",
    "adec": "http://schemas.microsoft.com/office/drawing/2017/decorative",
    "c": "http://schemas.openxmlformats.org/drawingml/2006/chart",
}

EMU_PER_PX = 9525
FILENAME_ALT_RE = re.compile(
    r"^[\w\-. ]+\.(png|jpe?g|gif|svg|webp|bmp|tiff?|wmf|emf)$", re.IGNORECASE
)
URL_ALT_RE = re.compile(r"^https?://\S+$", re.IGNORECASE)
ARROW_PRST_RE = re.compile(r"(Arrow|arrow|chevron|homePlate)")
PAGE_NUM_RE = re.compile(r"^\s*\d+(?:\s*/\s*\d+)?\s*$")
ROMAN_NUM_RE = re.compile(
    r"^(?=[ivxlcdm]+$)c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$", re.IGNORECASE
)
CITATION_START_RE = re.compile(
    r"^\s*\*?\s*(?:sumber|source|referensi|ref\.|adapted\s+from|adaptasi)\b",
    re.IGNORECASE,
)
STAT_TOKEN_RE = re.compile(
    r"^\s*[~<>±+\-]?\s*\d[\d.,/\-]*\s*"
    r"(?:%|x|ms|s|ns|us|µs|hz|khz|mhz|ghz|bps|kbps|mbps|gbps|tbps|"
    r"kb|mb|gb|tb|kw|mw|gw|kwh|mwh|w|v|a|m|km|cm|mm|kg|g|ton|°c|°f|"
    r"juta|ribu|miliar|triliun|million|billion|thousand|k|m|b)?\s*$",
    re.IGNORECASE,
)


def _is_non_title_token(text: str) -> bool:
    """Return True for pure numbers, stat/unit callouts, or symbol/single-letter tokens."""
    s = re.sub(r"\s+", " ", text).strip()
    if not s:
        return True
    if STAT_TOKEN_RE.fullmatch(s):
        return True
    if sum(1 for ch in s if ch.isalpha()) < 2:
        return True
    return False


def _truncate_word_boundary(text: str, limit: int = 140) -> str:
    s = re.sub(r"\s+", " ", text).strip()
    if len(s) <= limit:
        return s
    cut = s[: limit + 1]
    sp = cut.rfind(" ")
    if sp > 0:
        return cut[:sp].rstrip()
    return s[:limit].rstrip()


def _extract_shape_title_info(
    shp: _CollectedShape,
) -> Optional[Tuple[str, int, Set[int]]]:
    """
    Analyze a non-placeholder text shape as a title candidate.
    Returns (candidate_heading_text, heading_font_sz, consumed_para_indices_1based), or None.
    - Joins all non-empty paragraphs with a single space, truncating at a word boundary (<= 140 chars).
    - Drops trailing paragraphs in a much smaller font (<= 0.65x first paragraph font) so they stay as body paragraphs.
    - Exception: if the shape contains math or its full text exceeds 140 chars, keep ALL paragraphs as body
      blocks (consumed_para_indices = empty) and use only the first paragraph as the candidate.
    """
    tx_body = shp.element.find("p:txBody", NS)
    if tx_body is None:
        return None

    para_entries: List[Tuple[int, str, int, bool]] = []  # (p_idx_1based, clean_text, max_sz, has_math)
    for p_idx, p_el in enumerate(tx_body.findall("a:p", NS), start=1):
        p_text, p_maths, p_max_sz = _extract_paragraph_content(p_el, 0, "0", "0", [0])
        clean = re.sub(r"\{\{math:[^}]+\}\}", "", p_text)
        clean = re.sub(r"\s+", " ", clean).strip()
        if not clean and not p_maths:
            continue
        # Also inspect endParaRPr when runs have no explicit sz
        if p_max_sz == 0:
            epr = p_el.find("a:endParaRPr", NS)
            if epr is not None and epr.get("sz"):
                try:
                    p_max_sz = int(epr.get("sz"))
                except ValueError:
                    pass
        para_entries.append((p_idx, clean, p_max_sz, bool(p_maths)))

    if not para_entries:
        return None

    first_text = para_entries[0][1]
    if not first_text:
        return None

    first_sz = para_entries[0][2] or shp.max_font_sz or 1800
    has_math = shp.has_omml or any(pe[3] for pe in para_entries)
    full_joined = " ".join(pe[1] for pe in para_entries if pe[1]).strip()

    if has_math or len(full_joined) > 140:
        cand_text = _truncate_word_boundary(first_text, 140)
        if not cand_text:
            return None
        return (cand_text, first_sz, set())

    heading_entries: List[Tuple[int, str, int, bool]] = [para_entries[0]]
    for pe in para_entries[1:]:
        p_sz = pe[2]
        if p_sz > 0 and first_sz > 0 and p_sz <= int(first_sz * 0.65):
            break
        heading_entries.append(pe)

    heading_text = _truncate_word_boundary(
        " ".join(pe[1] for pe in heading_entries if pe[1]).strip(), 140
    )
    if not heading_text:
        return None
    consumed = {pe[0] for pe in heading_entries}
    return (heading_text, first_sz, consumed)


def _select_title_candidate(
    root_nodes: List["_LayoutNode"],
    boxless_shapes: List["_CollectedShape"],
    slide_w: int,
    slide_h: int,
    repeated_top_texts: Set[str],
) -> Tuple[Optional["_CollectedShape"], Optional[str], Set[int]]:
    """
    Choose the best non-placeholder title candidate shape on a slide lacking a semantic title.
    Prefers eligible non-container shapes starting in the top 30% (largest font, then highest),
    avoiding pure number/unit/symbol tokens and letting a much larger mid-slide cover/section
    title override a small running header or kicker. Falls back to the whole slide (and finally
    container shapes for full-panel covers) when no top-30% candidate exists.
    """
    standalone_shapes: List[_CollectedShape] = []
    large_panel_shapes: List[_CollectedShape] = []
    panel_area_threshold = 0.25 * slide_w * slide_h

    def _gather(nodes: List[_LayoutNode], inside_container: bool, in_large_panel: bool) -> None:
        for n in nodes:
            if n.is_arrow:
                continue
            if n.children:
                is_large = (n.w * n.h) >= panel_area_threshold
                if n.own_shape is not None and n.own_shape.kind == "sp" and is_large:
                    large_panel_shapes.append(n.own_shape)
                _gather(n.children, True, in_large_panel or is_large)
            elif n.own_shape is not None and n.own_shape.kind == "sp":
                if not inside_container and not n.own_shape.in_container:
                    standalone_shapes.append(n.own_shape)
                elif in_large_panel:
                    large_panel_shapes.append(n.own_shape)

    _gather(root_nodes, False, False)
    for s in boxless_shapes:
        if s.kind == "sp":
            standalone_shapes.append(s)

    def _build_candidates(
        shps: List[_CollectedShape],
    ) -> List[Tuple[_CollectedShape, str, int, Set[int]]]:
        cands: List[Tuple[_CollectedShape, str, int, Set[int]]] = []
        for s in shps:
            if s.is_chrome_ph or s.is_footer_chrome or s.is_title_ph or s.is_arrow:
                continue
            if not s.plain_text and not s.has_omml:
                continue
            info = _extract_shape_title_info(s)
            if info is None:
                continue
            h_txt, h_sz, consumed = info
            if len(h_txt) < 2 or _is_non_title_token(h_txt):
                continue
            cands.append((s, h_txt, h_sz, consumed))
        return cands

    def _pick(
        cands: List[Tuple[_CollectedShape, str, int, Set[int]]],
    ) -> Tuple[Optional[_CollectedShape], Optional[str], Set[int]]:
        if not cands:
            return None, None, set()
        top_limit = 0.30 * slide_h
        top_cands = [c for c in cands if c[0].has_box and c[0].y <= top_limit]
        if top_cands:
            top_cands.sort(key=lambda c: (-c[2], c[0].y, c[0].doc_order))
            best_top = top_cands[0]
            # If the top-30% winner is a small running header or eyebrow/kicker and a much
            # larger descriptive cover/section title sits mid-slide, pick the mid-slide title.
            is_running_hdr = best_top[0].plain_text in repeated_top_texts
            is_small_kicker = best_top[2] <= 3200 and (is_running_hdr or len(best_top[1]) <= 60)
            if is_small_kicker:
                mid_cands = [
                    c
                    for c in cands
                    if c[0].has_box
                    and top_limit < c[0].y <= 0.45 * slide_h
                    and c[2] >= 4000
                    and c[2] >= int(best_top[2] * 1.8)
                    and len(c[1]) >= 5
                ]
                if mid_cands:
                    mid_cands.sort(key=lambda c: (-c[2], c[0].y, c[0].doc_order))
                    best_mid = mid_cands[0]
                    return best_mid[0], best_mid[1], best_mid[3]
            return best_top[0], best_top[1], best_top[3]

        # No eligible shape in top 30%: fall back to whole slide (centered cover/section/question slides)
        cands.sort(key=lambda c: (-c[2], c[0].y if c[0].has_box else slide_h, c[0].doc_order))
        best = cands[0]
        return best[0], best[1], best[3]

    # Prefer standalone (non-container) text shapes; fall back to a large cover panel when none exist
    res = _pick(_build_candidates(standalone_shapes))
    if res[0] is not None:
        return res
    return _pick(_build_candidates(large_panel_shapes))


def _local(el: etree._Element) -> str:
    return etree.QName(el).localname


def _resolve_zip_target(base_dir: str, target: str) -> str:
    if target.startswith("/"):
        return target.lstrip("/")
    return posixpath.normpath(posixpath.join(base_dir, target))


def _read_rels(z: zipfile.ZipFile, part_path: str) -> Dict[str, Tuple[str, str]]:
    """Return mapping rId -> (rel_type, resolved_target_path)."""
    part_dir = posixpath.dirname(part_path)
    part_name = posixpath.basename(part_path)
    rels_path = posixpath.join(part_dir, "_rels", f"{part_name}.rels")
    rels: Dict[str, Tuple[str, str]] = {}
    if rels_path not in z.namelist():
        return rels
    tree = etree.fromstring(z.read(rels_path))
    for rel in tree:
        rid = rel.get("Id")
        rtype = rel.get("Type", "")
        target = rel.get("Target", "")
        target_mode = rel.get("TargetMode", "")
        if rid and target:
            if target_mode == "External":
                rels[rid] = (rtype, target)
            else:
                rels[rid] = (rtype, _resolve_zip_target(part_dir, target))
    return rels


def _get_slide_paths_and_size(z: zipfile.ZipFile) -> Tuple[List[str], int, int]:
    """Return ordered slide XML paths and slide canvas dimensions in EMUs."""
    slide_w, slide_h = 9144000, 6858000  # 10" x 7.5" default
    pres_path = "ppt/presentation.xml"
    if pres_path in z.namelist():
        pres_tree = etree.fromstring(z.read(pres_path))
        sld_sz = pres_tree.find("p:sldSz", NS)
        if sld_sz is not None:
            slide_w = int(sld_sz.get("cx", slide_w))
            slide_h = int(sld_sz.get("cy", slide_h))
        pres_rels = _read_rels(z, pres_path)
        ordered: List[str] = []
        for sld_id in pres_tree.xpath("./p:sldIdLst/p:sldId", namespaces=NS):
            rid = sld_id.get(f"{{{NS['r']}}}id")
            if rid and rid in pres_rels:
                _, target = pres_rels[rid]
                if target in z.namelist():
                    ordered.append(target)
        if ordered:
            return ordered, slide_w, slide_h

    fallback = sorted(
        [n for n in z.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)],
        key=lambda s: int(re.search(r"(\d+)\.xml$", s).group(1)),
    )
    return fallback, slide_w, slide_h


def _encode_crop_base64(
    raw_bytes: bytes, ext: str, max_width: int = 1024
) -> Tuple[Optional[str], Optional[str]]:
    """Safely encode raster bytes to compressed PNG/JPEG data URI via Pillow."""
    ext_low = ext.lower()
    if ext_low in (".wmf", ".emf", ".svg"):
        # Attempt Pillow open only if supported; otherwise graceful manual fallback
        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                img.load()
                return _pil_to_data_uri(img, max_width), None
        except Exception:
            return None, f"unsupported_vector_format:{ext_low}"

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            return _pil_to_data_uri(img, max_width), None
    except Exception as exc:
        logger.debug(f"Failed decoding image ({ext_low}): {exc}")
        return None, f"unreadable_image_format:{ext_low}"


def _pil_to_data_uri(img: Image.Image, max_width: int = 1024) -> str:
    if img.width > max_width and img.width > 0:
        ratio = max_width / float(img.width)
        new_h = max(1, int(img.height * ratio))
        img = img.resize((max_width, new_h), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        img.convert("RGBA").save(buf, format="PNG", compress_level=6)
        mime = "image/png"
    else:
        img.convert("RGB").save(buf, format="JPEG", quality=85, optimize=True)
        mime = "image/jpeg"
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _extract_xfrm_bbox(
    el: etree._Element,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
) -> Tuple[int, int, int, int, bool]:
    """Extract (x, y, cx, cy, has_box) in EMU from spPr/a:xfrm or grpSpPr/a:xfrm."""
    xfrm = None
    for tag in ("p:spPr/a:xfrm", "p:grpSpPr/a:xfrm", "p:xfrm"):
        found = el.find(tag, NS)
        if found is not None:
            xfrm = found
            break
    if xfrm is None:
        return (int(round(offset_x)), int(round(offset_y)), 0, 0, False)
    off = xfrm.find("a:off", NS)
    ext = xfrm.find("a:ext", NS)
    if off is None or ext is None:
        return (int(round(offset_x)), int(round(offset_y)), 0, 0, False)
    x = int(off.get("x", 0))
    y = int(off.get("y", 0))
    cx = int(ext.get("cx", 0))
    cy = int(ext.get("cy", 0))
    return (
        int(round(offset_x + x * scale_x)),
        int(round(offset_y + y * scale_y)),
        int(round(cx * scale_x)),
        int(round(cy * scale_y)),
        True,
    )


def _quick_shape_text_and_sz(el: etree._Element) -> Tuple[str, int, bool, int]:
    """Fast single-pass extraction of plain text, max font sz, OMML presence, and non-empty para count (ignoring mc:Fallback)."""
    para_texts: List[str] = []
    max_sz = 0
    has_omml = False

    def _walk(node: etree._Element, parts: List[str]) -> None:
        nonlocal max_sz, has_omml
        for ch in node:
            if not isinstance(ch.tag, str):
                continue
            loc = _local(ch)
            if loc == "Fallback":
                continue
            if loc == "AlternateContent":
                choice = ch.find("mc:Choice", NS)
                if choice is not None:
                    _walk(choice, parts)
                continue
            if loc in ("oMath", "oMathPara"):
                has_omml = True
                continue
            if loc in ("rPr", "defRPr", "endParaRPr"):
                sz = ch.get("sz")
                if sz:
                    try:
                        max_sz = max(max_sz, int(sz))
                    except ValueError:
                        pass
            elif loc == "t" and ch.tag == f"{{{NS['a']}}}t":
                if ch.text:
                    parts.append(ch.text)
            elif loc == "br":
                parts.append(" ")
            else:
                _walk(ch, parts)

    tx_body = el.find("p:txBody", NS)
    if tx_body is not None:
        for p_el in tx_body.findall("a:p", NS):
            parts: List[str] = []
            _walk(p_el, parts)
            pt = re.sub(r"\s+", " ", "".join(parts)).strip()
            if pt:
                para_texts.append(pt)
    text = " ".join(para_texts)
    return text, max_sz, has_omml, len(para_texts)


def _detect_arrow(
    kind: str, el: etree._Element, cx: int, cy: int, has_box: bool, has_content: bool
) -> Tuple[bool, str, str]:
    """Return (is_arrow, symbol, orient) for text-less arrow shapes and arrowed connectors."""
    if not has_box or has_content:
        return False, "→", "h"

    geom = el.find(".//a:prstGeom", NS)
    prst = geom.get("prst", "") if geom is not None else ""
    prst_is_arrow = bool(ARROW_PRST_RE.search(prst))

    tail_el = el.find("./p:spPr/a:ln/a:tailEnd", NS)
    head_el = el.find("./p:spPr/a:ln/a:headEnd", NS)
    tail_type = tail_el.get("type", "") if tail_el is not None else ""
    head_type = head_el.get("type", "") if head_el is not None else ""
    tail_arrow = bool(tail_type and tail_type != "none")
    head_arrow = bool(head_type and head_type != "none")
    conn_is_arrow = kind == "cxnSp" and (tail_arrow or head_arrow)

    if not prst_is_arrow and not conn_is_arrow:
        return False, "→", "h"

    xf = el.find("./p:spPr/a:xfrm", NS)
    rot_deg = 0
    flip_h = False
    flip_v = False
    if xf is not None:
        if xf.get("rot"):
            try:
                rot_deg = int(round(int(xf.get("rot")) / 60000.0)) % 360
            except ValueError:
                rot_deg = 0
        flip_h = xf.get("flipH") == "1"
        flip_v = xf.get("flipV") == "1"

    if prst_is_arrow:
        low = prst.lower()
        if "left" in low and "right" not in low:
            angle = 180
        elif "up" in low and "down" not in low:
            angle = 270
        elif "down" in low and "up" not in low:
            angle = 90
        else:
            angle = 0
        if flip_h and angle in (0, 180):
            angle = 180 - angle
        if flip_v and angle in (90, 270):
            angle = 360 - angle
        angle = (angle + rot_deg) % 360
        snapped = (int(round(angle / 90.0)) * 90) % 360
        if snapped == 180:
            return True, "←", "h"
        if snapped == 270:
            return True, "↑", "v"
        if snapped == 90:
            return True, "→", "v"
        return True, "→", "h"

    # Arrowed connector
    rot_snapped = (int(round(rot_deg / 90.0)) * 90) % 360
    eff_cx, eff_cy = (cy, cx) if rot_snapped in (90, 270) else (cx, cy)
    if eff_cx >= eff_cy:
        # Horizontal connector
        pointing_left = (head_arrow and not tail_arrow and not flip_h) or (
            tail_arrow and not head_arrow and flip_h
        )
        return True, ("←" if pointing_left else "→"), "h"
    else:
        # Vertical connector
        pointing_up = (head_arrow and not tail_arrow and not flip_v) or (
            tail_arrow and not head_arrow and flip_v
        )
        return True, ("↑" if pointing_up else "→"), "v"


def _is_page_number_text(text: str) -> bool:
    s = text.strip()
    if not s:
        return False
    if PAGE_NUM_RE.fullmatch(s):
        return True
    if len(s) <= 7 and ROMAN_NUM_RE.fullmatch(s):
        return True
    return False


def _has_visual_box(el: etree._Element) -> bool:
    sp_pr = el.find("p:spPr", NS)
    if sp_pr is not None:
        if (
            sp_pr.find("a:solidFill", NS) is not None
            or sp_pr.find("a:gradFill", NS) is not None
            or sp_pr.find("a:pattFill", NS) is not None
        ):
            return True
        ln = sp_pr.find("a:ln", NS)
        if ln is not None and ln.find("a:noFill", NS) is None:
            return True
    return el.find("./p:style/a:fillRef", NS) is not None


@dataclass
class _CollectedShape:
    kind: str  # "sp" | "cxnSp" | "pic" | "graphicFrame"
    element: etree._Element
    x: int
    y: int
    cx: int
    cy: int
    has_box: bool = True
    is_title_ph: bool = False
    ph_type: str = ""
    ph_idx: Optional[str] = None
    has_ph: bool = False
    is_chrome_ph: bool = False
    is_footer_chrome: bool = False
    doc_order: int = 0
    plain_text: str = ""
    para_count: int = 0
    max_font_sz: int = 0
    has_omml: bool = False
    is_arrow: bool = False
    arrow_symbol: str = "→"
    arrow_orient: str = "h"
    visual_box: bool = False
    in_container: bool = False


def _collect_shapes(
    container: etree._Element,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    counter: Optional[List[int]] = None,
) -> List[_CollectedShape]:
    """Recursively collect shapes from spTree/grpSp, ignoring mc:Fallback."""
    if counter is None:
        counter = [0]
    collected: List[_CollectedShape] = []
    for child in container:
        if not isinstance(child.tag, str):
            continue
        loc = _local(child)

        # Unwrap mc:AlternateContent -> mc:Choice ONLY
        if loc == "AlternateContent":
            choice = child.find("mc:Choice", NS)
            if choice is not None:
                collected.extend(
                    _collect_shapes(choice, offset_x, offset_y, scale_x, scale_y, counter)
                )
            continue
        if loc == "Fallback":
            continue

        if loc == "grpSp":
            gx, gy, gcx, gcy, g_has = _extract_xfrm_bbox(
                child, offset_x, offset_y, scale_x, scale_y
            )
            grp_xf = child.find("p:grpSpPr/a:xfrm", NS)
            ch_off = grp_xf.find("a:chOff", NS) if grp_xf is not None else None
            ch_ext = grp_xf.find("a:chExt", NS) if grp_xf is not None else None
            ch_x = int(ch_off.get("x", 0)) if ch_off is not None else 0
            ch_y = int(ch_off.get("y", 0)) if ch_off is not None else 0
            ch_cx = int(ch_ext.get("cx", 0)) if ch_ext is not None else 0
            ch_cy = int(ch_ext.get("cy", 0)) if ch_ext is not None else 0
            nsx = (gcx / float(ch_cx)) if (g_has and ch_cx > 0 and gcx > 0) else scale_x
            nsy = (gcy / float(ch_cy)) if (g_has and ch_cy > 0 and gcy > 0) else scale_y
            nox = (gx - ch_x * nsx) if g_has else offset_x
            noy = (gy - ch_y * nsy) if g_has else offset_y
            collected.extend(_collect_shapes(child, nox, noy, nsx, nsy, counter))
        elif loc in ("sp", "cxnSp", "pic", "graphicFrame"):
            x, y, cx, cy, has_box = _extract_xfrm_bbox(
                child, offset_x, offset_y, scale_x, scale_y
            )
            if loc != "cxnSp" and cx == 0 and cy == 0:
                has_box = False
            is_title = False
            ph_type = ""
            ph_idx: Optional[str] = None
            has_ph = False
            is_chrome_ph = False
            plain_text = ""
            para_count = 0
            max_font_sz = 0
            has_omml = False
            visual_box = False

            if loc == "sp":
                ph = child.find("p:nvSpPr/p:nvPr/p:ph", NS)
                if ph is not None:
                    has_ph = True
                    ph_type = ph.get("type", "") or ""
                    ph_idx = ph.get("idx")
                    if ph_type in ("title", "ctrTitle"):
                        is_title = True
                    elif ph_type in ("sldNum", "dt", "ftr"):
                        is_chrome_ph = True
                plain_text, max_font_sz, has_omml, para_count = _quick_shape_text_and_sz(child)
                visual_box = _has_visual_box(child)
            elif loc == "cxnSp":
                plain_text, max_font_sz, has_omml, para_count = _quick_shape_text_and_sz(child)

            has_content = bool(plain_text) or has_omml or loc in ("pic", "graphicFrame")
            is_arrow, arrow_sym, arrow_orient = _detect_arrow(
                loc, child, cx, cy, has_box, has_content
            )
            counter[0] += 1
            collected.append(
                _CollectedShape(
                    kind=loc,
                    element=child,
                    x=x,
                    y=y,
                    cx=cx,
                    cy=cy,
                    has_box=has_box,
                    is_title_ph=is_title,
                    ph_type=ph_type,
                    ph_idx=ph_idx,
                    has_ph=has_ph,
                    is_chrome_ph=is_chrome_ph,
                    doc_order=counter[0],
                    plain_text=plain_text,
                    para_count=para_count,
                    max_font_sz=max_font_sz,
                    has_omml=has_omml,
                    is_arrow=is_arrow,
                    arrow_symbol=arrow_sym,
                    arrow_orient=arrow_orient,
                    visual_box=visual_box,
                )
            )
    return collected


def _extract_placeholder_boxes(
    z: zipfile.ZipFile,
    part_path: str,
    cache: Dict[str, Dict[Tuple[str, Optional[str]], Tuple[int, int, int, int]]],
) -> Dict[Tuple[str, Optional[str]], Tuple[int, int, int, int]]:
    """Extract placeholder bbox map from a slideLayout or slideMaster XML (cached)."""
    if part_path in cache:
        return cache[part_path]
    boxes: Dict[Tuple[str, Optional[str]], Tuple[int, int, int, int]] = {}
    if part_path not in z.namelist():
        cache[part_path] = boxes
        return boxes
    tree = etree.fromstring(z.read(part_path))
    for sp in tree.xpath(".//p:sp", namespaces=NS):
        ph = sp.find("p:nvSpPr/p:nvPr/p:ph", NS)
        if ph is None:
            continue
        x, y, cx, cy, has_box = _extract_xfrm_bbox(sp)
        if not has_box or (cx == 0 and cy == 0):
            continue
        pt = ph.get("type", "") or ""
        pi = ph.get("idx")
        boxes[(pt, pi)] = (x, y, cx, cy)
        if pi is not None and ("", pi) not in boxes:
            boxes[("", pi)] = (x, y, cx, cy)
        if pt and (pt, None) not in boxes:
            boxes[(pt, None)] = (x, y, cx, cy)
    cache[part_path] = boxes
    return boxes


def _bullet_from_ppr(ppr: Optional[etree._Element], level: int) -> Tuple[bool, Optional[ListInfo]]:
    """(decided, info) for one paragraph-properties element; undecided means look further up."""
    if ppr is None:
        return False, None
    if ppr.find("a:buNone", NS) is not None:
        return True, None
    auto = ppr.find("a:buAutoNum", NS)
    if auto is not None:
        start = auto.get("startAt")
        return True, ListInfo(
            level=level,
            ordered=True,
            marker=autonumber_marker(auto.get("type", "")),
            start=int(start) if start and start.isdigit() else None,
        )
    if ppr.find("a:buChar", NS) is not None or ppr.find("a:buBlip", NS) is not None:
        return True, ListInfo(level=level)
    return False, None


class _BulletStyles:
    """Bullet settings a slide inherits from its layout and master (parts cached per deck)."""

    def __init__(self, z: zipfile.ZipFile, rels: Dict[str, Tuple[str, str]], cache: Dict[str, Any]):
        self.layout = self._part(z, rels, "slideLayout", cache)
        self.master = self._part(z, self.layout[1], "slideMaster", cache) if self.layout else None

    @staticmethod
    def _part(z: zipfile.ZipFile, rels: Dict[str, Tuple[str, str]], kind: str, cache: Dict[str, Any]) -> Any:
        for rtype, target in rels.values():
            if kind in rtype and target in z.namelist():
                if target not in cache:
                    cache[target] = (etree.fromstring(z.read(target)), _read_rels(z, target))
                return cache[target]
        return None

    @staticmethod
    def _placeholder(tree: etree._Element, shp: _CollectedShape, by_idx: bool) -> Optional[etree._Element]:
        fallback = None
        for sp in tree.iterfind(".//p:sp", NS):
            ph = sp.find("p:nvSpPr/p:nvPr/p:ph", NS)
            if ph is None:
                continue
            if by_idx and shp.ph_idx is not None and ph.get("idx") == shp.ph_idx:
                return sp
            same_type = (ph.get("type") or "body") == (shp.ph_type or "body")
            if fallback is None and same_type and not (by_idx and shp.ph_idx is not None):
                fallback = sp
        return fallback

    def resolve(self, shp: _CollectedShape, p_el: etree._Element) -> Optional[ListInfo]:
        ppr = p_el.find("a:pPr", NS)
        raw_level = ppr.get("lvl", "0") if ppr is not None else "0"
        level = min(int(raw_level), 8) if raw_level.isdigit() else 0
        lvl_tag = f"a:lvl{level + 1}pPr"
        chain = [ppr, shp.element.find(f"p:txBody/a:lstStyle/{lvl_tag}", NS)]
        # Text boxes outside placeholders only show bullets they set themselves.
        if shp.has_ph and not shp.is_title_ph:
            for part, by_idx in ((self.layout, True), (self.master, False)):
                sp = self._placeholder(part[0], shp, by_idx) if part else None
                if sp is not None:
                    chain.append(sp.find(f"p:txBody/a:lstStyle/{lvl_tag}", NS))
            if self.master:
                chain.append(self.master[0].find(f"p:txStyles/p:bodyStyle/{lvl_tag}", NS))
        for candidate in chain:
            decided, info = _bullet_from_ppr(candidate, level)
            if decided:
                return info
        return None


def _resolve_inherited_placeholder_boxes(
    z: zipfile.ZipFile,
    rels: Dict[str, Tuple[str, str]],
    shapes: List[_CollectedShape],
    ph_box_cache: Dict[str, Dict[Tuple[str, Optional[str]], Tuple[int, int, int, int]]],
) -> None:
    """Fill in inherited bounding boxes for boxless placeholder shapes from slideLayout/slideMaster."""
    need = [s for s in shapes if s.kind == "sp" and s.has_ph and not s.has_box and not s.is_chrome_ph]
    if not need:
        return

    layout_path: Optional[str] = None
    for _, (rtype, target) in rels.items():
        if "slideLayout" in rtype and target in z.namelist():
            layout_path = target
            break
    if not layout_path:
        return

    layout_boxes = _extract_placeholder_boxes(z, layout_path, ph_box_cache)
    master_boxes: Dict[Tuple[str, Optional[str]], Tuple[int, int, int, int]] = {}
    lrels = _read_rels(z, layout_path)
    for _, (rtype, target) in lrels.items():
        if "slideMaster" in rtype and target in z.namelist():
            master_boxes = _extract_placeholder_boxes(z, target, ph_box_cache)
            break

    for s in need:
        candidates = [
            (s.ph_type, s.ph_idx),
            ("", s.ph_idx),
            (s.ph_type, None),
        ]
        if not s.ph_type and s.ph_idx is not None:
            candidates.append(("body", s.ph_idx))
        found: Optional[Tuple[int, int, int, int]] = None
        for key in candidates:
            if key in layout_boxes:
                found = layout_boxes[key]
                break
        if found is None:
            for key in candidates:
                if key in master_boxes:
                    found = master_boxes[key]
                    break
        if found is not None:
            s.x, s.y, s.cx, s.cy = found
            s.has_box = True


def _box_inside(
    inner: Tuple[int, int, int, int],
    outer: Tuple[int, int, int, int],
    tol: float = 0.02,
    pad: int = 20000,
) -> bool:
    ix, iy, iw, ih = inner
    ox, oy, ow, oh = outer
    if ow <= 0 or oh <= 0:
        return False
    if iw * ih >= ow * oh:
        return False
    tx = ow * tol + pad
    ty = oh * tol + pad
    if (
        ix >= ox - tx
        and iy >= oy - ty
        and ix + iw <= ox + ow + tx
        and iy + ih <= oy + oh + ty
    ):
        return True
    # Allow a child text box that fits horizontally inside a card and has >=75% of its height inside
    # (common when the last bullet's bottom padding extends slightly past the card's bottom edge).
    if (
        ih > 0
        and iw > 0
        and (iw * ih) < 0.80 * (ow * oh)
        and ix >= ox - tx
        and ix + iw <= ox + ow + tx
    ):
        y_ov = min(iy + ih, oy + oh) - max(iy, oy)
        if y_ov >= 0.75 * ih:
            return True
    return False


@dataclass
class _LayoutNode:
    x0: int
    y0: int
    x1: int
    y1: int
    doc_order: int
    own_shape: Optional[_CollectedShape] = None
    children: Optional[List["_LayoutNode"]] = None
    is_arrow: bool = False
    arrow_symbol: str = "→"
    arrow_orient: str = "h"
    arrow_label_shape: Optional[_CollectedShape] = None
    raw_x0: Optional[int] = None
    raw_y0: Optional[int] = None
    raw_x1: Optional[int] = None
    raw_y1: Optional[int] = None

    @property
    def w(self) -> int:
        return max(0, self.x1 - self.x0)

    @property
    def h(self) -> int:
        return max(0, self.y1 - self.y0)

    @property
    def rx0(self) -> int:
        return self.x0 if self.raw_x0 is None else self.raw_x0

    @property
    def ry0(self) -> int:
        return self.y0 if self.raw_y0 is None else self.raw_y0

    @property
    def rx1(self) -> int:
        return self.x1 if self.raw_x1 is None else self.raw_x1

    @property
    def ry1(self) -> int:
        return self.y1 if self.raw_y1 is None else self.raw_y1

    @property
    def rw(self) -> int:
        return max(0, self.rx1 - self.rx0)

    @property
    def rh(self) -> int:
        return max(0, self.ry1 - self.ry0)


def _find_widest_gap(intervals: List[Tuple[int, int]]) -> Tuple[int, int, int]:
    """Return (gap_width, gap_start, gap_end) for the widest strictly positive gap, or (0, 0, 0)."""
    if len(intervals) < 2:
        return (0, 0, 0)
    ordered = sorted(intervals, key=lambda iv: (iv[0], iv[1]))
    cur_end = ordered[0][1]
    best = (0, 0, 0)
    for start, end in ordered[1:]:
        if start > cur_end:
            w = start - cur_end
            if w > best[0]:
                best = (w, cur_end, start)
        if end > cur_end:
            cur_end = end
    return best


def _fallback_reading_sort(nodes: List[_LayoutNode]) -> List[_LayoutNode]:
    """
    Order overlapping nodes without clean gaps: cluster items sitting on the same visual row
    (y0 within ~0.13 in, or vertical overlap >= 50% of taller height) and sort each row left-to-right.
    """
    ordered = sorted(nodes, key=lambda n: (n.y0, n.x0, n.doc_order))
    rows: List[Tuple[int, int, List[_LayoutNode]]] = []
    for n in ordered:
        placed = False
        for idx_r, (ry0, ry1, r_nodes) in enumerate(rows):
            max_h = max(n.h, ry1 - ry0, 1)
            y_ov = min(n.y1, ry1) - max(n.y0, ry0)
            if abs(n.y0 - ry0) <= 120000 or y_ov >= 0.50 * max_h:
                r_nodes.append(n)
                rows[idx_r] = (min(ry0, n.y0), max(ry1, n.y1), r_nodes)
                placed = True
                break
        if not placed:
            rows.append((n.y0, n.y1, [n]))
    res: List[_LayoutNode] = []
    for _, _, r_nodes in rows:
        r_nodes.sort(key=lambda n: (n.x0, n.y0, n.doc_order))
        res.extend(r_nodes)
    return res


def _xy_cut(nodes: List[_LayoutNode]) -> List[_LayoutNode]:
    """Recursively order layout nodes via XY-cut (widest gap; ties prefer horizontal)."""
    if len(nodes) <= 1:
        return list(nodes)

    h_gap, h_start, h_end = _find_widest_gap([(n.y0, n.y1) for n in nodes])
    v_gap, v_start, v_end = _find_widest_gap([(n.x0, n.x1) for n in nodes])

    if h_gap <= 0 and v_gap <= 0:
        return _fallback_reading_sort(nodes)

    if h_gap >= v_gap:
        top = [n for n in nodes if n.y1 <= h_start]
        bottom = [n for n in nodes if n.y1 > h_start]
        if not top or not bottom:
            return _fallback_reading_sort(nodes)
        return _xy_cut(top) + _xy_cut(bottom)

    left = [n for n in nodes if n.x1 <= v_start]
    right = [n for n in nodes if n.x1 > v_start]
    if not left or not right:
        return _fallback_reading_sort(nodes)
    return _xy_cut(left) + _xy_cut(right)


def _trim_arrow_overlaps(nodes: List[_LayoutNode]) -> List[_LayoutNode]:
    """
    Drop arrows that sit fully inside a sibling content/group box (not a connector),
    and trim arrow layout boxes along their travel axis when an end touches or overlaps
    a cross-axis-aligned neighbour by <= 50% of the arrow's own length.
    """
    non_arrows = [n for n in nodes if not n.is_arrow]
    if not non_arrows:
        return nodes

    kept: List[_LayoutNode] = []
    for node in nodes:
        if not node.is_arrow:
            kept.append(node)
            continue

        rx0, ry0, rx1, ry1 = node.rx0, node.ry0, node.rx1, node.ry1
        rw, rh = node.rw, node.rh

        # An arrow fully inside a sibling box is not a connector between boxes,
        # unless that box's whitespace overlaps a distinct cross-axis-aligned target right at the arrow's end.
        enclosing = [
            g
            for g in non_arrows
            if g.x0 <= rx0 and rx1 <= g.x1 and g.y0 <= ry0 and ry1 <= g.y1
        ]
        if enclosing:
            points_to_adjacent = False
            for g in enclosing:
                for h in non_arrows:
                    if h is g:
                        continue
                    if node.arrow_orient == "h" and rw > 0:
                        if min(h.y1, ry1) > max(h.y0, ry0):
                            if (0 <= h.x0 - rx1 <= rw and g.x1 > h.x0) or (
                                0 <= rx0 - h.x1 <= rw and g.x0 < h.x1
                            ):
                                points_to_adjacent = True
                                break
                    elif node.arrow_orient == "v" and rh > 0:
                        if min(h.x1, rx1) > max(h.x0, rx0):
                            if (0 <= h.y0 - ry1 <= rh and g.y1 > h.y0) or (
                                0 <= ry0 - h.y1 <= rh and g.y0 < h.y1
                            ):
                                points_to_adjacent = True
                                break
                if points_to_adjacent:
                    break
            if not points_to_adjacent:
                continue

        lx0, ly0, lx1, ly1 = node.x0, node.y0, node.x1, node.y1
        if node.arrow_orient == "h" and rw > 0:
            max_ov = int(rw * 0.50)
            trimmed_right = False
            trimmed_left = False
            for g in non_arrows:
                # Require cross-axis (vertical) alignment
                if min(g.y1, ry1) <= max(g.y0, ry0):
                    continue
                # Right-end overlap/touch: arrow enters left edge of g
                if rx0 < g.x0 <= rx1 <= g.x1 and (rx1 - g.x0) <= max_ov:
                    lx1 = min(lx1, g.x0 - 1)
                    trimmed_right = True
                # Left-end overlap/touch: arrow starts inside right edge of g
                elif g.x0 <= rx0 <= g.x1 < rx1 and (g.x1 - rx0) <= max_ov:
                    lx0 = max(lx0, g.x1 + 1)
                    trimmed_left = True
            # If an end was trimmed against a column member, also clear any sibling column header
            # whose edge sits in the same <=50% end zone so XY-cut does not split that column.
            if trimmed_right:
                for g in non_arrows:
                    if rx0 < g.x0 <= rx1 <= g.x1 and (rx1 - g.x0) <= max_ov:
                        lx1 = min(lx1, g.x0 - 1)
            if trimmed_left:
                for g in non_arrows:
                    if g.x0 <= rx0 <= g.x1 < rx1 and (g.x1 - rx0) <= max_ov:
                        lx0 = max(lx0, g.x1 + 1)
            if trimmed_right and not trimmed_left and lx1 > lx0:
                lx1 = lx0 + max(1, (lx1 - lx0) // 4)
            elif trimmed_left and not trimmed_right and lx1 > lx0:
                lx0 = lx1 - max(1, (lx1 - lx0) // 4)
            if lx0 > lx1:
                mid = (lx0 + lx1) // 2
                lx0 = lx1 = mid
        elif node.arrow_orient == "v" and rh > 0:
            max_ov = int(rh * 0.50)
            trimmed_bottom = False
            trimmed_top = False
            for g in non_arrows:
                # Require cross-axis (horizontal) alignment
                if min(g.x1, rx1) <= max(g.x0, rx0):
                    continue
                # Bottom-end overlap/touch: arrow enters top edge of g
                if ry0 < g.y0 <= ry1 <= g.y1 and (ry1 - g.y0) <= max_ov:
                    ly1 = min(ly1, g.y0 - 1)
                    trimmed_bottom = True
                # Top-end overlap/touch: arrow starts inside bottom edge of g
                elif g.y0 <= ry0 <= g.y1 < ry1 and (g.y1 - ry0) <= max_ov:
                    ly0 = max(ly0, g.y1 + 1)
                    trimmed_top = True
            if trimmed_bottom:
                for g in non_arrows:
                    if ry0 < g.y0 <= ry1 <= g.y1 and (ry1 - g.y0) <= max_ov:
                        ly1 = min(ly1, g.y0 - 1)
            if trimmed_top:
                for g in non_arrows:
                    if g.y0 <= ry0 <= g.y1 < ry1 and (g.y1 - ry0) <= max_ov:
                        ly0 = max(ly0, g.y1 + 1)
            if trimmed_bottom and not trimmed_top and ly1 > ly0:
                ly1 = ly0 + max(1, (ly1 - ly0) // 4)
            elif trimmed_top and not trimmed_bottom and ly1 > ly0:
                ly0 = ly1 - max(1, (ly1 - ly0) // 4)
            if ly0 > ly1:
                mid = (ly0 + ly1) // 2
                ly0 = ly1 = mid

        node.x0, node.y0, node.x1, node.y1 = lx0, ly0, lx1, ly1
        kept.append(node)

    return kept


def _attach_arrow_labels(nodes: List[_LayoutNode], slide_w: int) -> List[_LayoutNode]:
    """Attach standalone short text labels sitting near/over arrows and remove them as separate nodes."""
    arrows = [n for n in nodes if n.is_arrow]
    if not arrows:
        return nodes

    used_label_ids: Set[int] = set()
    for arr in arrows:
        ax0, ay0, ax1, ay1 = arr.rx0, arr.ry0, arr.rx1, arr.ry1
        aw, ah = arr.rw, arr.rh
        best_cand: Optional[_LayoutNode] = None
        best_score: Optional[Tuple[int, int]] = None
        for cand in nodes:
            if id(cand) in used_label_ids or cand.is_arrow or cand.children:
                continue
            shp = cand.own_shape
            if (
                shp is None
                or shp.kind != "sp"
                or shp.visual_box
                or not shp.plain_text
                or shp.has_omml
                or shp.para_count > 2
                or len(shp.plain_text) > 80
            ):
                continue

            if arr.arrow_orient == "h":
                # X-range overlap
                x_ov = min(cand.x1, ax1) - max(cand.x0, ax0)
                if x_ov <= 0:
                    continue
                # Avoid capturing wide slide-spanning headings/banners
                if cand.w > max(int(aw * 2.5), int(slide_w * 0.30)):
                    continue
                v_limit = max(ah, 250000)
                if cand.y0 <= ay1 and cand.y1 >= ay0:
                    # Do not capture a connected neighbour box that merely overlaps the arrow's end
                    if aw > 0 and (
                        (ax0 < cand.x0 <= ax1 <= cand.x1 and (ax1 - cand.x0) <= int(aw * 0.50))
                        or (cand.x0 <= ax0 <= cand.x1 < ax1 and (cand.x1 - ax0) <= int(aw * 0.50))
                    ):
                        continue
                    v_dist = 0
                elif 0 <= cand.y0 - ay1 <= v_limit:
                    v_dist = cand.y0 - ay1
                elif 0 <= ay0 - cand.y1 <= v_limit:
                    v_dist = ay0 - cand.y1
                else:
                    continue
                score = (v_dist, -x_ov)
            else:
                # Vertical arrow: label overlaps arrow box or sits beside it (not above/below connected boxes)
                y_ov = min(cand.y1, ay1) - max(cand.y0, ay0)
                if y_ov <= 0:
                    continue
                h_limit = max(aw, 250000)
                if cand.x0 <= ax1 and cand.x1 >= ax0:
                    # Do not capture a connected neighbour box that merely overlaps the arrow's top/bottom end
                    if ah > 0 and (
                        (ay0 < cand.y0 <= ay1 <= cand.y1 and (ay1 - cand.y0) <= int(ah * 0.50))
                        or (cand.y0 <= ay0 <= cand.y1 < ay1 and (cand.y1 - ay0) <= int(ah * 0.50))
                    ):
                        continue
                    h_dist = 0
                elif 0 <= cand.x0 - ax1 <= h_limit:
                    h_dist = cand.x0 - ax1
                elif 0 <= ax0 - cand.x1 <= h_limit:
                    h_dist = ax0 - cand.x1
                else:
                    continue
                if cand.w > int(slide_w * 0.30):
                    continue
                score = (h_dist, -y_ov)

            if best_score is None or score < best_score:
                best_score = score
                best_cand = cand

        if best_cand is not None:
            arr.arrow_label_shape = best_cand.own_shape
            used_label_ids.add(id(best_cand))

    return [n for n in nodes if id(n) not in used_label_ids]


def _build_layout_tree(
    shapes: List[_CollectedShape], slide_w: int, slide_h: int
) -> Tuple[List[_CollectedShape], List[_LayoutNode], List[_CollectedShape]]:
    """
    Partition slide shapes into:
      - title_shapes (title placeholders, ordered top-to-bottom, left-to-right)
      - ordered root _LayoutNode list (container-grouped, label-attached, XY-cut)
      - boxless_shapes (content shapes with no bbox, in document order)
    Chrome shapes (ftr/sldNum/dt placeholders and detected footer textboxes) are dropped.
    """
    title_shapes: List[_CollectedShape] = []
    boxless_shapes: List[_CollectedShape] = []
    active_boxed: List[_CollectedShape] = []

    for shp in shapes:
        if shp.is_title_ph:
            title_shapes.append(shp)
            continue
        if shp.is_chrome_ph or shp.is_footer_chrome:
            continue
        is_content = (
            (shp.kind == "sp" and not shp.is_arrow and (bool(shp.plain_text) or shp.has_omml))
            or shp.kind in ("pic", "graphicFrame")
        )
        if not shp.has_box:
            if is_content:
                boxless_shapes.append(shp)
            continue
        active_boxed.append(shp)

    title_shapes.sort(key=lambda s: (s.y, s.x, s.doc_order))

    max_container_area = 0.50 * slide_w * slide_h
    containers: List[_CollectedShape] = [
        s
        for s in active_boxed
        if s.kind == "sp"
        and not s.is_arrow
        and s.visual_box
        and s.cx > 0
        and s.cy > 0
        and (s.cx * s.cy) < max_container_area
    ]
    container_ids = {id(c) for c in containers}

    def _is_content(s: _CollectedShape) -> bool:
        return (
            (s.kind == "sp" and not s.is_arrow and (bool(s.plain_text) or s.has_omml))
            or s.kind in ("pic", "graphicFrame")
        )

    def _smallest_enclosing(s: _CollectedShape) -> Optional[_CollectedShape]:
        sbox = (s.x, s.y, s.cx, s.cy)
        best: Optional[_CollectedShape] = None
        best_area: Optional[int] = None
        for c in containers:
            if c is s:
                continue
            cbox = (c.x, c.y, c.cx, c.cy)
            if _box_inside(sbox, cbox):
                area = c.cx * c.cy
                if best_area is None or area < best_area:
                    best_area = area
                    best = c
        return best

    # Map each container and each content shape to its smallest enclosing container
    parent_of: Dict[int, Optional[_CollectedShape]] = {}
    for s in active_boxed:
        if _is_content(s) or id(s) in container_ids:
            enc = _smallest_enclosing(s)
            parent_of[id(s)] = enc
            if enc is not None:
                s.in_container = True

    # Count content shapes inside each container (recursively) so arrows only attach to real multi-content containers
    children_map: Dict[int, List[_CollectedShape]] = defaultdict(list)
    for s in active_boxed:
        if id(s) in parent_of and parent_of[id(s)] is not None:
            children_map[id(parent_of[id(s)])].append(s)

    content_count_cache: Dict[int, int] = {}

    def _count_content(c: _CollectedShape) -> int:
        cid = id(c)
        if cid in content_count_cache:
            return content_count_cache[cid]
        cnt = 1 if _is_content(c) else 0
        for ch in children_map.get(cid, []):
            if id(ch) in container_ids:
                cnt += _count_content(ch)
            elif _is_content(ch):
                cnt += 1
        content_count_cache[cid] = cnt
        return cnt

    # Attach arrows only to enclosing containers that hold >= 2 content shapes
    for s in active_boxed:
        if s.is_arrow:
            enc = _smallest_enclosing(s)
            while enc is not None and _count_content(enc) < 2:
                enc = parent_of.get(id(enc))
            parent_of[id(s)] = enc
            if enc is not None:
                children_map[id(enc)].append(s)

    def _build_node(s: _CollectedShape) -> Optional[_LayoutNode]:
        if s.is_arrow:
            rx0, ry0, rx1, ry1 = s.x, s.y, s.x + s.cx, s.y + s.cy
            lx0, ly0, lx1, ly1 = rx0, ry0, rx1, ry1
            if s.kind == "cxnSp":
                # Connectors snap directly to connected shape edges (0 EMU gap).
                # Inset along the connector span for XY-cut so clean gaps open up.
                if s.cx > 40000 and s.cy <= 50000:
                    dx = int(s.cx * 0.35)
                    lx0, lx1 = rx0 + dx, rx1 - dx
                elif s.cy > 40000 and s.cx <= 50000:
                    dy = int(s.cy * 0.35)
                    ly0, ly1 = ry0 + dy, ry1 - dy
                else:
                    if s.cx > 40000:
                        dx = min(int(s.cx * 0.15), 80000)
                        lx0, lx1 = rx0 + dx, rx1 - dx
                    if s.cy > 40000:
                        dy = min(int(s.cy * 0.15), 80000)
                        ly0, ly1 = ry0 + dy, ry1 - dy
            return _LayoutNode(
                x0=lx0,
                y0=ly0,
                x1=lx1,
                y1=ly1,
                doc_order=s.doc_order,
                own_shape=s,
                is_arrow=True,
                arrow_symbol=s.arrow_symbol,
                arrow_orient=s.arrow_orient,
                raw_x0=rx0,
                raw_y0=ry0,
                raw_x1=rx1,
                raw_y1=ry1,
            )

        child_nodes: List[_LayoutNode] = []
        for ch in children_map.get(id(s), []):
            built = _build_node(ch)
            if built is not None:
                child_nodes.append(built)

        own_has_content = _is_content(s)
        if not own_has_content and not child_nodes:
            return None

        # Collapse empty container with only 1 child so decorative highlight borders don't bloat its box
        if not own_has_content and len(child_nodes) == 1:
            return child_nodes[0]

        if child_nodes:
            child_nodes = _trim_arrow_overlaps(child_nodes)
            child_nodes = _attach_arrow_labels(child_nodes, slide_w)
            child_nodes = _xy_cut(child_nodes)

        return _LayoutNode(
            x0=s.x,
            y0=s.y,
            x1=s.x + s.cx,
            y1=s.y + s.cy,
            doc_order=s.doc_order,
            own_shape=s if own_has_content else None,
            children=child_nodes or None,
        )

    roots: List[_LayoutNode] = []
    for s in active_boxed:
        if id(s) in parent_of and parent_of[id(s)] is None:
            built = _build_node(s)
            if built is not None:
                roots.append(built)

    roots = _trim_arrow_overlaps(roots)
    roots = _attach_arrow_labels(roots, slide_w)
    roots = _xy_cut(roots)
    return title_shapes, roots, boxless_shapes


def _collect_node_shapes(node: _LayoutNode) -> List[_CollectedShape]:
    """Flatten a non-arrow layout node into its ordered shapes (container own shape first)."""
    res: List[_CollectedShape] = []
    if node.own_shape is not None:
        res.append(node.own_shape)
    if node.children:
        for ch in node.children:
            if not ch.is_arrow:
                res.extend(_collect_node_shapes(ch))
    return res


def _node_short_flow_text(node: _LayoutNode) -> Optional[str]:
    """
    If a non-arrow group node qualifies for compact flow rendering
    (<= 3 text shapes, <= 140 chars, no math, no images, no tables/charts, no inner arrows),
    return its formatted string ('first' or 'first: rest joined with "; "'), else None.
    """
    if node.is_arrow:
        return None

    def _has_inner_arrow(n: _LayoutNode) -> bool:
        if n.children:
            for ch in n.children:
                if ch.is_arrow or _has_inner_arrow(ch):
                    return True
        return False

    if _has_inner_arrow(node):
        return None

    shps = _collect_node_shapes(node)
    if not shps or len(shps) > 3:
        return None

    text_parts: List[str] = []
    total_chars = 0
    for s in shps:
        if s.kind != "sp" or s.has_omml:
            return None
        tx_body = s.element.find("p:txBody", NS)
        if tx_body is None:
            return None
        shape_paras: List[str] = []
        for p_el in tx_body.findall("a:p", NS):
            p_txt, p_maths, _ = _extract_paragraph_content(p_el, 0, "0", "0", [0])
            if p_maths:
                return None
            p_txt = re.sub(r"\s+", " ", p_txt).strip()
            if p_txt:
                shape_paras.append(p_txt)
        if not shape_paras:
            continue
        text_parts.append(" ".join(shape_paras))

    if not text_parts:
        return None
    total_chars = sum(len(t) for t in text_parts)
    if total_chars > 140:
        return None
    if len(text_parts) == 1:
        return text_parts[0]
    return f"{text_parts[0]}: {'; '.join(text_parts[1:])}"


def _arrow_aligned_with_neighbors(
    prev_node: _LayoutNode, arr_node: _LayoutNode, next_node: _LayoutNode
) -> bool:
    """Check whether prev_node and next_node are geometrically aligned along arr_node's direction."""
    if arr_node.arrow_orient == "h":
        tol_y = min(max(arr_node.rh // 2, 90000), 180000)
        prev_y_ok = min(prev_node.y1, arr_node.ry1) >= max(prev_node.y0, arr_node.ry0) - tol_y
        next_y_ok = min(next_node.y1, arr_node.ry1) >= max(next_node.y0, arr_node.ry0) - tol_y
        order_ok = (prev_node.x0 + prev_node.x1) <= (next_node.x0 + next_node.x1)
        return prev_y_ok and next_y_ok and order_ok
    else:
        tol_x = min(max(arr_node.rw // 2, 90000), 180000)
        prev_x_ok = min(prev_node.x1, arr_node.rx1) >= max(prev_node.x0, arr_node.rx0) - tol_x
        next_x_ok = min(next_node.x1, arr_node.rx1) >= max(next_node.x0, arr_node.rx0) - tol_x
        order_ok = (prev_node.y0 + prev_node.y1) <= (next_node.y0 + next_node.y1)
        return prev_x_ok and next_x_ok and order_ok


def _check_alt_quality(descr: str) -> Optional[str]:
    if not descr:
        return None
    if FILENAME_ALT_RE.fullmatch(descr):
        return "auto_generated_filename_alt"
    if URL_ALT_RE.match(descr):
        return "raw_url_alt"
    return None


_MATH_MARKER_RE = re.compile(r"\{\{math:([^}]+)\}\}")


def _resolve_math_markers(text: str, maths: List[Tuple[str, str, bool, Any]]) -> str:
    """Replace ``{{math:<eid>}}`` markers with their LaTeX for human-readable context.

    Markers with no matching formula are dropped so they never surface as raw text.
    """
    latex_by_id = {eid: latex for eid, latex, _, _ in maths}
    resolved = _MATH_MARKER_RE.sub(lambda m: latex_by_id.get(m.group(1), ""), text)
    return re.sub(r"[ \t]{2,}", " ", resolved).strip()


def _extract_paragraph_content(
    p_el: etree._Element,
    slide_idx: int,
    shape_id: str,
    para_id: str,
    math_counter: List[int],
) -> Tuple[str, List[Tuple[str, str, bool, etree._Element]], int]:
    """
    Walk an <a:p> in document order, respecting <mc:Choice> and ignoring <mc:Fallback>.
    Returns:
      - paragraph text with {{math:element_id}} markers
      - list of (element_id, latex, is_block_node, omath_node)
      - max font size (sz in hundredths of a point)
    """
    tokens: List[str] = []
    math_items: List[Tuple[str, str, bool, etree._Element]] = []
    max_sz = 0
    plain_char_count = 0

    def _walk_para_children(parent: etree._Element) -> None:
        nonlocal max_sz, plain_char_count
        for ch in parent:
            if not isinstance(ch.tag, str):
                continue
            loc = _local(ch)
            if loc == "Fallback":
                continue
            if loc == "AlternateContent":
                choice = ch.find("mc:Choice", NS)
                if choice is not None:
                    _walk_para_children(choice)
                continue
            if loc == "r":
                rpr = ch.find("a:rPr", NS)
                if rpr is not None and rpr.get("sz"):
                    try:
                        max_sz = max(max_sz, int(rpr.get("sz")))
                    except ValueError:
                        pass
                t_el = ch.find("a:t", NS)
                if t_el is not None and t_el.text:
                    tokens.append(t_el.text)
                    plain_char_count += len(t_el.text.strip())
            elif loc == "fld":
                rpr = ch.find("a:rPr", NS)
                if rpr is not None and rpr.get("sz"):
                    try:
                        max_sz = max(max_sz, int(rpr.get("sz")))
                    except ValueError:
                        pass
                t_el = ch.find("a:t", NS)
                if t_el is not None and t_el.text:
                    tokens.append(t_el.text)
                    plain_char_count += len(t_el.text.strip())
            elif loc == "br":
                tokens.append("\n")
            elif loc == "m" and ch.tag == f"{{{NS['a14']}}}m":
                _walk_para_children(ch)
            elif loc == "oMathPara":
                omaths = ch.findall("m:oMath", NS)
                if not omaths:
                    math_counter[0] += 1
                    eid = f"s{slide_idx}-math-{math_counter[0]}"
                    latex = omml_to_latex(ch)
                    tokens.append(f"{{{{math:{eid}}}}}")
                    math_items.append((eid, latex, True, ch))
                else:
                    for om in omaths:
                        math_counter[0] += 1
                        eid = f"s{slide_idx}-math-{math_counter[0]}"
                        latex = omml_to_latex(om)
                        tokens.append(f"{{{{math:{eid}}}}}")
                        math_items.append((eid, latex, True, om))
            elif loc == "oMath":
                math_counter[0] += 1
                eid = f"s{slide_idx}-math-{math_counter[0]}"
                latex = omml_to_latex(ch)
                tokens.append(f"{{{{math:{eid}}}}}")
                math_items.append((eid, latex, False, ch))
            elif loc == "pPr":
                def_rpr = ch.find("a:defRPr", NS)
                if def_rpr is not None and def_rpr.get("sz"):
                    try:
                        max_sz = max(max_sz, int(def_rpr.get("sz")))
                    except ValueError:
                        pass

    _walk_para_children(p_el)
    joined = "".join(tokens).strip()
    return joined, math_items, max_sz


def inspect_pptx(file_bytes: bytes, document_id: str) -> InspectionResult:
    """Inspect a .pptx binary buffer deterministically and produce AST + issues."""
    try:
        zf = zipfile.ZipFile(io.BytesIO(file_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("Invalid PPTX archive: file is corrupted or not a valid ZIP") from exc

    with zf as z:
        slide_paths, slide_w, slide_h = _get_slide_paths_and_size(z)
        total_slides = len(slide_paths)

        # Pass 1: Collect shapes, media bytes, cross-slide image frequencies & footer chrome
        media_cache: Dict[str, bytes] = {}
        media_hashes: Dict[str, str] = {}
        hash_slide_occurrences: Dict[str, Set[int]] = defaultdict(set)
        hash_bboxes: Dict[str, List[Tuple[int, int, int, int]]] = defaultdict(list)

        slide_entries: List[
            Tuple[int, str, etree._Element, Dict[str, Tuple[str, str]], List[_CollectedShape]]
        ] = []
        bottom_band_text_slides: Dict[str, Set[int]] = defaultdict(set)
        top_band_text_slides: Dict[str, Set[int]] = defaultdict(set)
        top_header_cands: Dict[str, List[Tuple[int, _CollectedShape]]] = defaultdict(list)
        slide_bottom_cands: Dict[int, List[_CollectedShape]] = defaultdict(list)
        ph_box_cache: Dict[str, Dict[Tuple[str, Optional[str]], Tuple[int, int, int, int]]] = {}

        for idx, s_path in enumerate(slide_paths, start=1):
            tree = etree.fromstring(z.read(s_path))
            rels = _read_rels(z, s_path)
            sp_tree = tree.find("p:cSld/p:spTree", NS)
            shapes = _collect_shapes(sp_tree) if sp_tree is not None else []
            _resolve_inherited_placeholder_boxes(z, rels, shapes, ph_box_cache)
            slide_entries.append((idx, s_path, tree, rels, shapes))

            for shp in shapes:
                if shp.kind == "sp" and not shp.has_ph and shp.has_box and shp.plain_text:
                    if shp.y <= 0.30 * slide_h:
                        top_band_text_slides[shp.plain_text].add(idx)
                    if (
                        shp.y < 0.15 * slide_h
                        and shp.cy <= 0.08 * slide_h
                        and shp.para_count <= 1
                        and len(shp.plain_text) <= 100
                    ):
                        top_header_cands[shp.plain_text].append((idx, shp))
                    if (
                        shp.y >= 0.90 * slide_h
                        and shp.cy <= 0.08 * slide_h
                        and (shp.max_font_sz == 0 or shp.max_font_sz <= 1600)
                    ):
                        slide_bottom_cands[idx].append(shp)
                        bottom_band_text_slides[shp.plain_text].add(idx)

                if shp.kind != "pic":
                    continue
                blip = shp.element.find(".//p:blipFill/a:blip", NS)
                if blip is None:
                    continue
                rid = blip.get(f"{{{NS['r']}}}embed")
                if not rid or rid not in rels:
                    continue
                _, target = rels[rid]
                if target not in z.namelist():
                    continue
                if target not in media_cache:
                    raw = z.read(target)
                    media_cache[target] = raw
                    media_hashes[target] = hashlib.sha256(raw).hexdigest()
                h = media_hashes[target]
                hash_slide_occurrences[h].add(idx)
                hash_bboxes[h].append((shp.x, shp.y, shp.cx, shp.cy))

        # Running top-band headers repeated verbatim across >= 3 slides (top < 15%, thin single-line
        # strip, smaller than another text shape on most of those slides): treat as slide chrome so
        # they are neither title candidates nor emitted as body blocks.
        slide_shapes_by_idx = {idx: shps for idx, _, _, _, shps in slide_entries}
        for txt, occ_list in top_header_cands.items():
            occ_slides = {s_idx for s_idx, _ in occ_list}
            if len(occ_slides) < 3:
                continue
            slides_with_larger = 0
            for s_idx in occ_slides:
                hdr_sz = max(
                    (s.max_font_sz or 1800) for si, s in occ_list if si == s_idx
                )
                if any(
                    other.kind == "sp"
                    and other.plain_text
                    and other.plain_text != txt
                    and not other.is_chrome_ph
                    and (other.max_font_sz or 1800) > hdr_sz
                    for other in slide_shapes_by_idx[s_idx]
                ):
                    slides_with_larger += 1
            if slides_with_larger >= max(2, (len(occ_slides) + 1) // 2):
                for _, s in occ_list:
                    s.is_footer_chrome = True

        repeated_top_texts: Set[str] = {
            txt
            for txt, occ in top_band_text_slides.items()
            if len(occ) >= 3 and len(occ) >= 0.30 * max(total_slides, 1)
        }

        # Mark non-placeholder footer chrome shapes across slides
        for idx, cands in slide_bottom_cands.items():
            slide_has_digits = any(_is_page_number_text(s.plain_text) for s in cands)
            for s in cands:
                if CITATION_START_RE.match(s.plain_text):
                    continue
                if (
                    _is_page_number_text(s.plain_text)
                    or len(bottom_band_text_slides[s.plain_text]) >= 2
                    or slide_has_digits
                ):
                    s.is_footer_chrome = True

        repeated_ornament_hashes: Set[str] = set()
        if total_slides >= 4:
            # Template ornaments (doodles, tape, corner art) reuse one picture at one spot
            # on several slides. Count the slides at the most common position.
            min_slides = max(3, int(round(0.25 * total_slides)))
            for h, occ_slides in hash_slide_occurrences.items():
                if len(occ_slides) < min_slides:
                    continue
                spots = Counter(
                    (round(b[0] / max(slide_w, 1) / 0.04), round(b[1] / max(slide_h, 1) / 0.04))
                    for b in hash_bboxes[h]
                )
                if spots.most_common(1)[0][1] >= min_slides:
                    repeated_ornament_hashes.add(h)
                elif len(occ_slides) >= max(4, int(round(0.3 * total_slides))):
                    # Reused on many slides at shifting spots: still template decoration (or a logo).
                    repeated_ornament_hashes.add(h)

        # Pass 2: Extract SlideDocument AST and IssueDraft list
        slides_ast: List[SlideDocument] = []
        issues: List[IssueDraft] = []
        unique_hashes_seen: Set[str] = set()
        stats = InspectionStats(total_slides=total_slides)
        crop_cache: Dict[str, Tuple[Optional[str], Optional[str]]] = {}
        # One review item per repeated decorative picture, not one per slide it appears on.
        decorative_issue_by_hash: Dict[str, IssueDraft] = {}

        bullet_part_cache: Dict[str, Any] = {}
        for idx, s_path, tree, rels, shapes in slide_entries:
            bullet_styles = _BulletStyles(z, rels, bullet_part_cache)
            title_shapes, root_nodes, boxless_shapes = _build_layout_tree(
                shapes, slide_w, slide_h
            )

            # Speaker notes
            speaker_notes: Optional[str] = None
            for _, (rtype, target) in rels.items():
                if "notesSlide" in rtype and target in z.namelist():
                    ntree = etree.fromstring(z.read(target))
                    note_texts = [
                        "".join(p.xpath(".//a:t/text()", namespaces=NS)).strip()
                        for p in ntree.xpath(".//p:txBody/a:p", namespaces=NS)
                    ]
                    joined_notes = "\n".join(t for t in note_texts if t)
                    if joined_notes:
                        speaker_notes = joined_notes
                    break

            math_counter = [0]
            blocks: List[SlideBlock] = []
            semantic_title_text: Optional[str] = None
            chosen_title_shape: Optional[_CollectedShape] = None
            title_candidate: Optional[str] = None
            consumed_title_paras: Set[int] = set()
            body_text_chars = 0
            non_dec_pics_on_slide = 0
            slide_has_issues = False
            pic_counter = 0
            tbl_counter = 0
            chart_counter = 0
            flow_counter = 0
            emitted_shape_seq = 0

            def _emit_shape(shp: _CollectedShape) -> None:
                nonlocal semantic_title_text, body_text_chars, non_dec_pics_on_slide
                nonlocal slide_has_issues, pic_counter, tbl_counter, chart_counter
                nonlocal emitted_shape_seq

                emitted_shape_seq += 1
                shp_idx = emitted_shape_seq

                if shp.kind == "sp":
                    if shp.is_chrome_ph or shp.is_footer_chrome:
                        return
                    nv = shp.element.find("p:nvSpPr/p:cNvPr", NS)
                    shape_id = nv.get("id", str(shp_idx)) if nv is not None else str(shp_idx)

                    tx_body = shp.element.find("p:txBody", NS)
                    if tx_body is None:
                        return

                    paras = tx_body.findall("a:p", NS)
                    shape_plain_parts: List[str] = []
                    shape_max_sz = 0
                    skip_paras = consumed_title_paras if shp is chosen_title_shape else set()

                    for p_idx, p_el in enumerate(paras, start=1):
                        if p_idx in skip_paras:
                            continue
                        para_id = f"s{idx}-sp{shape_id}-p{p_idx}"
                        p_text, p_maths, p_max_sz = _extract_paragraph_content(
                            p_el, idx, shape_id, para_id, math_counter
                        )
                        shape_max_sz = max(shape_max_sz, p_max_sz)
                        if not p_text and not p_maths:
                            continue

                        # Determine whether inline math vs standalone block math
                        text_without_markers = re.sub(r"\{\{math:[^}]+\}\}", "", p_text).strip()
                        para_has_surrounding_text = bool(text_without_markers)

                        if shp.is_title_ph:
                            # Render plain readable text for title
                            clean_title = p_text
                            for eid, latex, _, _ in p_maths:
                                clean_title = clean_title.replace(f"{{{{math:{eid}}}}}", latex)
                            shape_plain_parts.append(clean_title)
                        else:
                            body_text_chars += len(text_without_markers)

                        info = None if shp.is_title_ph else bullet_styles.resolve(shp, p_el)
                        # Emit blocks & formula issues
                        if len(p_maths) == 1 and not para_has_surrounding_text:
                            eid, latex, is_block_node, _ = p_maths[0]
                            blocks.append(
                                SlideBlock(
                                    element_id=eid,
                                    block_type="math_block",
                                    latex=latex,
                                    **(info.block_fields() if info else {}),
                                )
                            )
                            stats.omml_formulas += 1
                            slide_has_issues = True
                            issues.append(
                                IssueDraft(
                                    element_id=eid,
                                    page_number=idx,
                                    issue_type="formula_omml",
                                    wcag_ref="1.3.1",
                                    extraction_origin="deterministic_omml",
                                    region_meta={
                                        "shape_id": shape_id,
                                        "paragraph_id": para_id,
                                        "is_inline": False,
                                        "display_mode": "block",
                                        "complexity": classify_formula_complexity(latex, True),
                                        "bbox_emu": [shp.x, shp.y, shp.cx, shp.cy],
                                    },
                                    context_text=semantic_title_text or title_candidate or f"Slide {idx}",
                                    draft_latex=latex,
                                    confidence_score=1.0,
                                )
                            )
                        else:
                            if not shp.is_title_ph:
                                # Bullets typed as characters, possibly several per paragraph
                                parts = split_list_lines(p_text.split("\n"))
                                if not any(part.info for part in parts):
                                    parts = [TextPart(p_text)]
                                for part_no, part in enumerate(parts, start=1):
                                    part_info = part.info
                                    if info is not None and part_info is None:
                                        part_info = info
                                    elif info is not None and part_info is not None:
                                        part_info.level = max(part_info.level, info.level)
                                    blocks.append(
                                        SlideBlock(
                                            element_id=para_id if part_no == 1 else f"{para_id}-{part_no}",
                                            block_type="paragraph",
                                            text=part.text,
                                            inline_math_ids=[
                                                m[0] for m in p_maths if f"{{{{math:{m[0]}}}}}" in part.text
                                            ],
                                            **(part_info.block_fields() if part_info else {}),
                                        )
                                    )
                            for eid, latex, is_block_node, _ in p_maths:
                                is_inline = para_has_surrounding_text and not is_block_node
                                stats.omml_formulas += 1
                                slide_has_issues = True
                                issues.append(
                                    IssueDraft(
                                        element_id=eid,
                                        page_number=idx,
                                        issue_type="formula_omml",
                                        wcag_ref="1.3.1",
                                        extraction_origin="deterministic_omml",
                                        region_meta={
                                            "shape_id": shape_id,
                                            "paragraph_id": para_id,
                                            "is_inline": is_inline,
                                            "display_mode": "inline" if is_inline else "block",
                                            "complexity": classify_formula_complexity(
                                                latex, not is_inline
                                            ),
                                            "bbox_emu": [shp.x, shp.y, shp.cx, shp.cy],
                                        },
                                        context_text=_resolve_math_markers(
                                            p_text, p_maths
                                        ),
                                        draft_latex=latex,
                                        confidence_score=1.0,
                                    )
                                )

                    if shp.is_title_ph and shape_plain_parts:
                        joined_title = " ".join(shape_plain_parts).strip()
                        if joined_title:
                            semantic_title_text = (
                                f"{semantic_title_text} — {joined_title}"
                                if semantic_title_text
                                else joined_title
                            )

                elif shp.kind == "pic":
                    pic_counter += 1
                    cnv = shp.element.find("p:nvPicPr/p:cNvPr", NS)
                    shape_id = cnv.get("id", f"p{pic_counter}") if cnv is not None else f"p{pic_counter}"
                    descr = (cnv.get("descr") or "").strip() if cnv is not None else ""
                    is_explicit_dec = bool(
                        shp.element.xpath('.//adec:decorative[@val="1"]', namespaces=NS)
                    )

                    blip = shp.element.find(".//p:blipFill/a:blip", NS)
                    rid = blip.get(f"{{{NS['r']}}}embed") if blip is not None else None
                    target = rels.get(rid, ("", ""))[1] if rid else ""
                    media_bytes = media_cache.get(target)
                    img_hash = media_hashes.get(target)
                    if img_hash:
                        unique_hashes_seen.add(img_hash)

                    stats.total_images += 1
                    eid = f"s{idx}-pic-{pic_counter}"

                    if is_explicit_dec:
                        stats.decorative_images += 1
                        blocks.append(
                            SlideBlock(
                                element_id=eid,
                                block_type="image",
                                is_decorative=True,
                                image_sha256=img_hash,
                            )
                        )
                        return

                    non_dec_pics_on_slide += 1

                    # Decorative heuristic check
                    px_w = shp.cx // EMU_PER_PX
                    px_h = shp.cy // EMU_PER_PX
                    dec_reasons: List[str] = []
                    if shp.cx >= 0.92 * slide_w and shp.cy >= 0.92 * slide_h:
                        dec_reasons.append("full_slide_background")
                    if 0 < px_w < 24 and 0 < px_h < 24:
                        dec_reasons.append("tiny_icon")
                    if img_hash and img_hash in repeated_ornament_hashes:
                        dec_reasons.append("repeated_template_ornament")
                    suggested_dec = bool(dec_reasons)
                    if suggested_dec:
                        stats.suggested_decorative_images += 1

                    alt_quality_issue = _check_alt_quality(descr)
                    has_valid_alt = bool(descr) and alt_quality_issue is None

                    blocks.append(
                        SlideBlock(
                            element_id=eid,
                            block_type="image",
                            alt_text=descr if has_valid_alt else None,
                            is_decorative=False,
                            image_sha256=img_hash,
                        )
                    )

                    if has_valid_alt:
                        pass  # passes the image check (schemas.readiness_from_stats)
                    elif suggested_dec and img_hash and img_hash in decorative_issue_by_hash:
                        first = decorative_issue_by_hash[img_hash]
                        first.region_meta["occurrences"] = int(first.region_meta.get("occurrences", 1)) + 1
                        first.region_meta.setdefault("other_slides", []).append(idx)
                        stats.missing_alt += 1  # still lacks alt; the first occurrence's issue covers the fix
                    else:
                        stats.missing_alt += 1
                        slide_has_issues = True
                        crop_uri: Optional[str] = None
                        decode_note: Optional[str] = None
                        if media_bytes is not None:
                            ext = posixpath.splitext(target)[1] or ".png"
                            # The same picture often repeats across slides: encode it once.
                            cache_key = img_hash or str(id(media_bytes))
                            if cache_key not in crop_cache:
                                crop_cache[cache_key] = _encode_crop_base64(media_bytes, ext)
                            crop_uri, decode_note = crop_cache[cache_key]

                        notes = []
                        if suggested_dec:
                            notes.append("suggested_decorative:" + ",".join(dec_reasons))
                        if alt_quality_issue:
                            notes.append(f"{alt_quality_issue}:{descr}")
                        if decode_note:
                            notes.append(decode_note)

                        issues.append(
                            IssueDraft(
                                element_id=eid,
                                page_number=idx,
                                issue_type="missing_alt",
                                wcag_ref="1.1.1",
                                extraction_origin="vision_llm_draft",
                                region_meta={
                                    "shape_id": shape_id,
                                    "bbox_emu": [shp.x, shp.y, shp.cx, shp.cy],
                                    "px_size": [px_w, px_h],
                                    "original_descr": descr,
                                },
                                image_sha256=img_hash,
                                suggested_decorative=suggested_dec,
                                quality_note="; ".join(notes) if notes else None,
                                context_text=semantic_title_text or f"Slide {idx}",
                                crop_image_base64=crop_uri,
                                needs_manual_edit=bool(decode_note) or crop_uri is None,
                            )
                        )
                        if suggested_dec and img_hash:
                            decorative_issue_by_hash[img_hash] = issues[-1]

                elif shp.kind == "graphicFrame":
                    # Tables
                    for tbl in shp.element.xpath(".//a:tbl", namespaces=NS):
                        tbl_counter += 1
                        rows_data: List[List[str]] = []
                        for tr in tbl.findall("a:tr", NS):
                            row_cells = []
                            for tc in tr.findall("a:tc", NS):
                                cell_txt = " ".join(
                                    "".join(p.xpath(".//a:t/text()", namespaces=NS)).strip()
                                    for p in tc.xpath(".//a:p", namespaces=NS)
                                ).strip()
                                row_cells.append(cell_txt)
                            rows_data.append(row_cells)
                        if rows_data:
                            body_text_chars += sum(len(c) for r in rows_data for c in r)
                            blocks.append(
                                SlideBlock(
                                    element_id=f"s{idx}-tbl-{tbl_counter}",
                                    block_type="table",
                                    headers=rows_data[0],
                                    rows=rows_data[1:],
                                )
                            )

                    # Charts (P1-01 foundation)
                    for chart_ref in shp.element.xpath(".//c:chart", namespaces=NS):
                        chart_counter += 1
                        rid = chart_ref.get(f"{{{NS['r']}}}id")
                        title: Optional[str] = None
                        table = None
                        if rid and rid in rels:
                            _, c_target = rels[rid]
                            if c_target in z.namelist():
                                c_tree = etree.fromstring(z.read(c_target))
                                title, table = chart_title(c_tree), chart_table(c_tree)

                        cid = f"s{idx}-chart-{chart_counter}"
                        stats.charts_detected += 1
                        slide_has_issues = True
                        blocks.append(
                            SlideBlock(
                                element_id=cid,
                                block_type="chart",
                                text=title or f"Chart {chart_counter}",
                            )
                        )
                        issues.append(
                            IssueDraft(
                                element_id=cid,
                                page_number=idx,
                                issue_type="chart_image",
                                wcag_ref="1.1.1",
                                extraction_origin="heuristic_candidate",
                                region_meta={
                                    "bbox_emu": [shp.x, shp.y, shp.cx, shp.cy],
                                    **({"chart_table": table} if table else {}),
                                },
                                context_text=title or semantic_title_text or f"Slide {idx}",
                                draft_alt_text=(
                                    f"{table['chart_type'].capitalize()} chart: {table['caption']}. "
                                    "The values are in the data table."
                                    if table
                                    else title
                                ),
                                confidence_score=0.8,
                            )
                        )

            def _emit_node(node: _LayoutNode) -> None:
                if node.own_shape is not None:
                    _emit_shape(node.own_shape)
                if node.children:
                    _emit_node_sequence(node.children)

            def _emit_node_sequence(seq: List[_LayoutNode]) -> None:
                nonlocal flow_counter, body_text_chars
                i = 0
                n = len(seq)
                while i < n:
                    cur = seq[i]
                    if cur.is_arrow:
                        # Orphan arrow (no preceding group): never drop any attached label text
                        if cur.arrow_label_shape is not None:
                            _emit_shape(cur.arrow_label_shape)
                        i += 1
                        continue

                    # Check if a chain starts at i: group, arrow+, group, arrow+, ...
                    k_arrow_end = i + 1
                    while k_arrow_end < n and seq[k_arrow_end].is_arrow:
                        k_arrow_end += 1

                    if k_arrow_end > i + 1 and k_arrow_end < n:
                        chain_groups: List[_LayoutNode] = [seq[i]]
                        chain_arrow_runs: List[List[_LayoutNode]] = []
                        j = i
                        while True:
                            a_start = j + 1
                            a_end = a_start
                            while a_end < n and seq[a_end].is_arrow:
                                a_end += 1
                            if a_end > a_start and a_end < n:
                                chain_arrow_runs.append(seq[a_start:a_end])
                                chain_groups.append(seq[a_end])
                                j = a_end
                            else:
                                break

                        all_single_arrows = all(len(run) == 1 for run in chain_arrow_runs)
                        short_texts = [_node_short_flow_text(g) for g in chain_groups]
                        all_short = all(t is not None for t in short_texts)
                        all_aligned = all_single_arrows and all(
                            _arrow_aligned_with_neighbors(
                                chain_groups[k], chain_arrow_runs[k][0], chain_groups[k + 1]
                            )
                            for k in range(len(chain_arrow_runs))
                        )

                        if all_short and all_aligned:
                            parts: List[str] = [short_texts[0]]  # type: ignore[list-item]
                            for k, run in enumerate(chain_arrow_runs):
                                arr = run[0]
                                sym = arr.arrow_symbol
                                lbl = (
                                    arr.arrow_label_shape.plain_text
                                    if arr.arrow_label_shape is not None
                                    else ""
                                )
                                if lbl:
                                    parts.append(f" {sym} {lbl} {sym} ")
                                else:
                                    parts.append(f" {sym} ")
                                parts.append(short_texts[k + 1])  # type: ignore[arg-type]
                            flow_text = "".join(parts)
                            flow_counter += 1
                            blocks.append(
                                SlideBlock(
                                    element_id=f"s{idx}-flow{flow_counter}",
                                    block_type="paragraph",
                                    text=flow_text,
                                )
                            )
                            body_text_chars += len(flow_text)
                        else:
                            for k, g in enumerate(chain_groups):
                                _emit_node(g)
                                if k < len(chain_arrow_runs):
                                    run = chain_arrow_runs[k]
                                    sym = (
                                        "→"
                                        if any(a.arrow_symbol == "→" for a in run)
                                        else run[0].arrow_symbol
                                    )
                                    lbls = [
                                        a.arrow_label_shape.plain_text
                                        for a in run
                                        if a.arrow_label_shape is not None
                                        and a.arrow_label_shape.plain_text
                                    ]
                                    lbl = "; ".join(lbls)
                                    flow_counter += 1
                                    flow_text = f"{sym} {lbl}" if lbl else sym
                                    blocks.append(
                                        SlideBlock(
                                            element_id=f"s{idx}-flow{flow_counter}",
                                            block_type="paragraph",
                                            text=flow_text,
                                        )
                                    )
                                    if lbl:
                                        body_text_chars += len(lbl)
                        i = j + 1
                    else:
                        _emit_node(cur)
                        i += 1

            # Emit title placeholders first; if none, choose a title candidate shape before body emission
            for shp in title_shapes:
                _emit_shape(shp)
            if not semantic_title_text:
                chosen_title_shape, title_candidate, consumed_title_paras = (
                    _select_title_candidate(
                        root_nodes, boxless_shapes, slide_w, slide_h, repeated_top_texts
                    )
                )
            _emit_node_sequence(root_nodes)
            for shp in boxless_shapes:
                _emit_shape(shp)

            # Title audit per slide (WCAG 2.4.2 / 2.4.6)
            has_semantic_title = bool(semantic_title_text)
            if has_semantic_title:
                blocks.insert(
                    0,
                    SlideBlock(
                        element_id=f"s{idx}-title",
                        block_type="heading",
                        text=semantic_title_text,
                    ),
                )
            else:
                stats.missing_titles += 1
                slide_has_issues = True
                blocks.insert(
                    0,
                    SlideBlock(
                        element_id=f"s{idx}-title",
                        block_type="heading",
                        text=title_candidate or f"Slide {idx}",
                    ),
                )
                issues.append(
                    IssueDraft(
                        element_id=f"s{idx}-title",
                        page_number=idx,
                        issue_type="missing_title",
                        wcag_ref="2.4.6",
                        extraction_origin="heuristic_candidate",
                        region_meta={"slide_index": idx},
                        context_text=title_candidate or f"Slide {idx}",
                        draft_heading=title_candidate or f"Slide {idx}",
                        confidence_score=0.85 if title_candidate else 0.5,
                    )
                )

            # Image-only slide check (F-08): a slide that is only a picture, with no title
            # either. A titled figure slide is already covered by its missing_alt issue.
            has_any_title = bool(semantic_title_text or title_candidate)
            if non_dec_pics_on_slide > 0 and body_text_chars == 0 and not has_any_title:
                stats.image_only_slides += 1
                slide_has_issues = True
                # A lone full-slide picture is the slide's content, not a background to skip.
                if non_dec_pics_on_slide == 1:
                    for issue in issues:
                        first_note, *other_notes = (issue.quality_note or "").split("; ")
                        if issue.page_number == idx and first_note == "suggested_decorative:full_slide_background":
                            issue.suggested_decorative = False
                            issue.quality_note = "; ".join(other_notes) or None
                            stats.suggested_decorative_images -= 1
                            decorative_issue_by_hash.pop(issue.image_sha256, None)
                # The reviewer needs to see the scan, and its text is read from the same picture.
                pictures = [
                    i
                    for i in issues
                    if i.page_number == idx and i.issue_type == "missing_alt" and not i.suggested_decorative
                ]
                scan = pictures[0] if len(pictures) == 1 else None
                issues.append(
                    IssueDraft(
                        element_id=f"s{idx}-image-only",
                        page_number=idx,
                        issue_type="image_only_slide",
                        wcag_ref="1.1.1",
                        extraction_origin="heuristic_candidate",
                        region_meta={"non_decorative_images": non_dec_pics_on_slide},
                        image_sha256=scan.image_sha256 if scan else None,
                        crop_image_base64=scan.crop_image_base64 if scan else None,
                        context_text=semantic_title_text or title_candidate or f"Slide {idx}",
                        confidence_score=1.0,
                    )
                )

            if slide_has_issues:
                stats.slides_with_issues += 1

            slides_ast.append(
                SlideDocument(
                    slide_index=idx,
                    has_semantic_title=has_semantic_title,
                    title_text=semantic_title_text,
                    title_candidate=title_candidate,
                    blocks=blocks,
                    speaker_notes=speaker_notes,
                    has_issues=slide_has_issues,
                )
            )

        stats.unique_image_hashes = len(unique_hashes_seen)
        readiness = readiness_from_stats(stats, total_slides)
        assign_checks(issues)

        return InspectionResult(
            document_id=document_id,
            file_type="pptx",
            total_slides=total_slides,
            readiness_score_initial=readiness,
            issues_detected=len(issues),
            stats=stats,
            slides=slides_ast,
            issues=issues,
        )
