"""
Deterministic OpenXML (.pptx) Structural Inspector & AST Extractor.

Implements Equadoc SSOT Section 11.1 & ADR-003:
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
    InspectionResult,
    InspectionStats,
    IssueDraft,
    SlideBlock,
    SlideDocument,
)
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


def _extract_xfrm_bbox(el: etree._Element, offset_x: int = 0, offset_y: int = 0) -> Tuple[int, int, int, int]:
    """Extract (x, y, cx, cy) in EMU from spPr/a:xfrm or grpSpPr/a:xfrm."""
    xfrm = None
    for tag in ("p:spPr/a:xfrm", "p:grpSpPr/a:xfrm", "p:xfrm"):
        found = el.find(tag, NS)
        if found is not None:
            xfrm = found
            break
    if xfrm is None:
        return (offset_x, offset_y, 0, 0)
    off = xfrm.find("a:off", NS)
    ext = xfrm.find("a:ext", NS)
    x = int(off.get("x", 0)) if off is not None else 0
    y = int(off.get("y", 0)) if off is not None else 0
    cx = int(ext.get("cx", 0)) if ext is not None else 0
    cy = int(ext.get("cy", 0)) if ext is not None else 0
    return (offset_x + x, offset_y + y, cx, cy)


@dataclass
class _CollectedShape:
    kind: str  # "sp" | "pic" | "graphicFrame"
    element: etree._Element
    x: int
    y: int
    cx: int
    cy: int
    is_title_ph: bool = False


def _collect_shapes(
    container: etree._Element, offset_x: int = 0, offset_y: int = 0
) -> List[_CollectedShape]:
    """Recursively collect shapes from spTree/grpSp, ignoring mc:Fallback."""
    collected: List[_CollectedShape] = []
    for child in container:
        if not isinstance(child.tag, str):
            continue
        loc = _local(child)

        # Unwrap mc:AlternateContent -> mc:Choice ONLY
        if loc == "AlternateContent":
            choice = child.find("mc:Choice", NS)
            if choice is not None:
                collected.extend(_collect_shapes(choice, offset_x, offset_y))
            continue
        if loc == "Fallback":
            continue

        if loc == "grpSp":
            gx, gy, _, _ = _extract_xfrm_bbox(child, offset_x, offset_y)
            # Adjust by child offset if present
            ch_off = child.find("p:grpSpPr/a:xfrm/a:chOff", NS)
            ch_x = int(ch_off.get("x", 0)) if ch_off is not None else 0
            ch_y = int(ch_off.get("y", 0)) if ch_off is not None else 0
            collected.extend(_collect_shapes(child, gx - ch_x, gy - ch_y))
        elif loc in ("sp", "pic", "graphicFrame"):
            x, y, cx, cy = _extract_xfrm_bbox(child, offset_x, offset_y)
            is_title = False
            if loc == "sp":
                ph = child.find("p:nvSpPr/p:nvPr/p:ph", NS)
                if ph is not None and ph.get("type") in ("title", "ctrTitle"):
                    is_title = True
            collected.append(
                _CollectedShape(
                    kind=loc,
                    element=child,
                    x=x,
                    y=y,
                    cx=cx,
                    cy=cy,
                    is_title_ph=is_title,
                )
            )
    return collected


def _check_alt_quality(descr: str) -> Optional[str]:
    if not descr:
        return None
    if FILENAME_ALT_RE.fullmatch(descr):
        return "auto_generated_filename_alt"
    if URL_ALT_RE.match(descr):
        return "raw_url_alt"
    return None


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

        # Pass 1: Collect media bytes & cross-slide image frequencies for decorative detection
        media_cache: Dict[str, bytes] = {}
        media_hashes: Dict[str, str] = {}
        hash_slide_occurrences: Dict[str, Set[int]] = defaultdict(set)
        hash_bboxes: Dict[str, List[Tuple[int, int, int, int]]] = defaultdict(list)

        slide_trees: List[Tuple[int, str, etree._Element, Dict[str, Tuple[str, str]]]] = []
        for idx, s_path in enumerate(slide_paths, start=1):
            tree = etree.fromstring(z.read(s_path))
            rels = _read_rels(z, s_path)
            slide_trees.append((idx, s_path, tree, rels))

            sp_tree = tree.find("p:cSld/p:spTree", NS)
            if sp_tree is None:
                continue
            for shp in _collect_shapes(sp_tree):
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

        auditable_elements = 0
        passed_elements = 0

        for idx, s_path, tree, rels in slide_trees:
            sp_tree = tree.find("p:cSld/p:spTree", NS)
            shapes = _collect_shapes(sp_tree) if sp_tree is not None else []
            # Sort visual reading order: title placeholders first, then top-to-bottom bands, left-to-right
            shapes.sort(
                key=lambda s: (
                    0 if s.is_title_ph else 1,
                    round((s.y / max(slide_h, 1)) * 12),
                    s.x,
                )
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
            top_candidates: List[Tuple[int, int, str]] = []  # (font_sz, y, text)
            body_text_chars = 0
            non_dec_pics_on_slide = 0
            slide_has_issues = False
            pic_counter = 0
            tbl_counter = 0
            chart_counter = 0

            # First pass on slide shapes to collect paragraph strings & resolve title
            for shp_idx, shp in enumerate(shapes, start=1):
                if shp.kind == "sp":
                    nv = shp.element.find("p:nvSpPr/p:cNvPr", NS)
                    shape_id = nv.get("id", str(shp_idx)) if nv is not None else str(shp_idx)
                    ph = shp.element.find("p:nvSpPr/p:nvPr/p:ph", NS)
                    ph_type = ph.get("type", "") if ph is not None else ""
                    is_chrome_ph = ph_type in ("sldNum", "dt", "ftr")

                    tx_body = shp.element.find("p:txBody", NS)
                    if tx_body is None:
                        continue

                    paras = tx_body.findall("a:p", NS)
                    shape_plain_parts: List[str] = []
                    shape_max_sz = 0

                    for p_idx, p_el in enumerate(paras, start=1):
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
                        elif not is_chrome_ph:
                            body_text_chars += len(text_without_markers)

                        # Emit blocks & formula issues
                        if len(p_maths) == 1 and not para_has_surrounding_text:
                            eid, latex, is_block_node, _ = p_maths[0]
                            blocks.append(
                                SlideBlock(
                                    element_id=eid,
                                    block_type="math_block",
                                    latex=latex,
                                )
                            )
                            stats.omml_formulas += 1
                            auditable_elements += 1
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
                                    context_text=semantic_title_text or f"Slide {idx}",
                                    draft_latex=latex,
                                    confidence_score=1.0,
                                )
                            )
                        else:
                            if not shp.is_title_ph:
                                blocks.append(
                                    SlideBlock(
                                        element_id=para_id,
                                        block_type="paragraph",
                                        text=p_text,
                                        inline_math_ids=[m[0] for m in p_maths],
                                    )
                                )
                            for eid, latex, is_block_node, _ in p_maths:
                                is_inline = para_has_surrounding_text and not is_block_node
                                stats.omml_formulas += 1
                                auditable_elements += 1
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
                                        context_text=re.sub(
                                            r"\{\{math:([^}]+)\}\}", r"[\1]", p_text
                                        ),
                                        draft_latex=latex,
                                        confidence_score=1.0,
                                    )
                                )

                        if not shp.is_title_ph and not is_chrome_ph:
                            plain_cand = re.sub(r"\{\{math:[^}]+\}\}", "", p_text).strip()
                            if plain_cand and shp.y <= 0.45 * slide_h and len(plain_cand) >= 2:
                                top_candidates.append(
                                    (p_max_sz or 1800, shp.y, plain_cand)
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
                        continue

                    non_dec_pics_on_slide += 1
                    auditable_elements += 1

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
                        passed_elements += 1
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
                        chart_title = None
                        if rid and rid in rels:
                            _, c_target = rels[rid]
                            if c_target in z.namelist():
                                c_tree = etree.fromstring(z.read(c_target))
                                c_txt = "".join(
                                    c_tree.xpath(".//c:title//a:t/text()", namespaces=NS)
                                ).strip()
                                chart_title = c_txt or None

                        cid = f"s{idx}-chart-{chart_counter}"
                        stats.charts_detected += 1
                        auditable_elements += 1
                        slide_has_issues = True
                        blocks.append(
                            SlideBlock(
                                element_id=cid,
                                block_type="chart",
                                text=chart_title or f"Chart {chart_counter}",
                            )
                        )
                        issues.append(
                            IssueDraft(
                                element_id=cid,
                                page_number=idx,
                                issue_type="chart_image",
                                wcag_ref="1.1.1",
                                extraction_origin="heuristic_candidate",
                                region_meta={"bbox_emu": [shp.x, shp.y, shp.cx, shp.cy]},
                                context_text=chart_title or semantic_title_text or f"Slide {idx}",
                                draft_alt_text=chart_title,
                                confidence_score=0.8,
                            )
                        )

            # Title audit per slide (WCAG 2.4.2 / 2.4.6)
            auditable_elements += 1
            has_semantic_title = bool(semantic_title_text)
            title_candidate: Optional[str] = None
            if has_semantic_title:
                passed_elements += 1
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
                if top_candidates:
                    top_candidates.sort(key=lambda item: (-item[0], item[1]))
                    title_candidate = top_candidates[0][2][:140]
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
                issues.append(
                    IssueDraft(
                        element_id=f"s{idx}-image-only",
                        page_number=idx,
                        issue_type="image_only_slide",
                        wcag_ref="1.1.1",
                        extraction_origin="heuristic_candidate",
                        region_meta={"non_decorative_images": non_dec_pics_on_slide},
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
        readiness = (
            round((passed_elements / auditable_elements) * 100.0, 1)
            if auditable_elements > 0
            else 100.0
        )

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
