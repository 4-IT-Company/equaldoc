# Frozen copy of apps/worker/parsers/pdf_parser.py at commit c5f8519 (Semifinal).
# Used only as the "Before" side of run_benchmark.py. Do not edit.
"""
PDF Structural Inspector & Corrupted Math / Bitmap Cropper (PyMuPDF).

Implements Equadoc SSOT Section 11.1 & Fact F-10:
- Inspects PDF text layers for glyph substitution corruption (e.g., Sinhala U+0DB1 `න`,
  Private Use Area glyphs U+E000..U+F8FF, U+FFFD) and math-font formula blocks.
- Crops detected math regions at high DPI (216 DPI) for Vision LLM LaTeX drafting.
- Extracts embedded raster images, computes SHA-256 hashes, filters repeated
  template ornaments, and checks PDF StructTree /Alt availability.
- Detects scanned/image-only pages (WCAG 1.1.1).
"""

from __future__ import annotations

import base64
import hashlib
import io
import logging
import re
from collections import defaultdict
from typing import Any, Dict, List, Optional, Set, Tuple
import pymupdf as fitz  # PyMuPDF
from PIL import Image

from schemas import (
    InspectionResult,
    InspectionStats,
    IssueDraft,
    SlideBlock,
    SlideDocument,
)

logger = logging.getLogger("equadoc-worker.pdf")

MATH_FONT_KEYWORDS = (
    "cambriamath",
    "cambria math",
    "cmmi",
    "cmsy",
    "cmex",
    "msbm",
    "msam",
    "symbol",
    "stix",
    "asana",
    "mtex",
)

STRONG_MATH_CHARS = set("∫∬∭∮∑∏√∞≡≢≤≥≠≈∂∇∈∉∀∃⇒⇔±∓×÷⊕⊗")


def _encode_png_bytes(png_bytes: bytes, max_width: int = 1024) -> str:
    try:
        with Image.open(io.BytesIO(png_bytes)) as img:
            if img.width > max_width and img.width > 0:
                ratio = max_width / float(img.width)
                img = img.resize((max_width, max(1, int(img.height * ratio))), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            img.convert("RGB").save(buf, format="PNG", optimize=True)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/png;base64,{b64}"
    except Exception:
        b64 = base64.b64encode(png_bytes).decode("ascii")
        return f"data:image/png;base64,{b64}"


def _has_struct_alt_entries(doc: fitz.Document) -> bool:
    """Check whether the PDF contains a StructTreeRoot with any /Alt attributes."""
    try:
        catalog_xref = doc.pdf_catalog()
        if not catalog_xref:
            return False
        catalog_str = doc.xref_object(catalog_xref)
        if "/StructTreeRoot" not in catalog_str:
            return False
        for xref in range(1, doc.xref_length()):
            try:
                obj = doc.xref_object(xref, compressed=True)
                if "/Alt" in obj:
                    return True
            except Exception:
                continue
    except Exception:
        return False
    return False


def _detect_math_or_corrupted_block(block: Dict[str, Any]) -> Tuple[bool, List[str], str]:
    """
    Analyze a PyMuPDF text block dict for corrupted math glyphs (F-10)
    or strong math-font equation blocks.
    Returns (is_math, anomaly_tags, preview_text).
    """
    lines = block.get("lines", [])
    all_text_parts: List[str] = []
    anomalies: Set[str] = set()
    math_font_chars = 0
    total_chars = 0

    for line in lines:
        for span in line.get("spans", []):
            txt = span.get("text", "")
            font = (span.get("font") or "").lower().replace("-", "").replace(" ", "")
            all_text_parts.append(txt)
            stripped = txt.strip()
            total_chars += len(stripped)

            if "\u0db1" in txt:
                anomalies.add("sinhala_integral_corruption_U+0DB1")
            if "\ufffd" in txt:
                anomalies.add("replacement_char_U+FFFD")
            if any(0xE000 <= ord(c) <= 0xF8FF for c in txt):
                anomalies.add("private_use_area_glyph")

            if any(k.replace(" ", "") in font for k in MATH_FONT_KEYWORDS):
                math_font_chars += len(stripped)

    joined = " ".join(part.strip() for part in all_text_parts if part.strip()).strip()
    if not joined:
        return False, [], ""

    if anomalies:
        return True, sorted(anomalies), joined[:200]

    has_strong_math_sym = any(c in STRONG_MATH_CHARS for c in joined)
    if math_font_chars >= 2 and (has_strong_math_sym or "=" in joined or "^" in joined):
        anomalies.add("math_font_equation_block")
        return True, sorted(anomalies), joined[:200]

    if has_strong_math_sym and len(joined) <= 220:
        anomalies.add("math_symbol_equation_block")
        return True, sorted(anomalies), joined[:200]

    return False, [], joined


def inspect_pdf(file_bytes: bytes, document_id: str) -> InspectionResult:
    """Inspect a .pdf binary buffer using PyMuPDF and produce AST + crop issues."""
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError("Invalid PDF document: unable to open stream") from exc

    with doc:
        total_pages = len(doc)
        has_any_alt_struct = _has_struct_alt_entries(doc)

        # Pass 1: Cross-page image SHA-256 frequency analysis for repeated logos/backgrounds
        xref_bytes_cache: Dict[int, bytes] = {}
        xref_hash_cache: Dict[int, str] = {}
        hash_page_occ: Dict[str, Set[int]] = defaultdict(set)
        hash_bboxes: Dict[str, List[Tuple[float, float, float, float]]] = defaultdict(list)

        for p_idx in range(total_pages):
            page = doc[p_idx]
            pw = max(page.rect.width, 1.0)
            ph = max(page.rect.height, 1.0)
            for info in page.get_image_info(xrefs=True):
                xref = info.get("xref", 0)
                bbox = info.get("bbox", (0, 0, 0, 0))
                if (bbox[2] - bbox[0]) <= 1 or (bbox[3] - bbox[1]) <= 1:
                    continue
                if xref and xref not in xref_bytes_cache:
                    try:
                        extracted = doc.extract_image(xref)
                        raw = extracted["image"]
                        xref_bytes_cache[xref] = raw
                        xref_hash_cache[xref] = hashlib.sha256(raw).hexdigest()
                    except Exception:
                        continue
                h = xref_hash_cache.get(xref)
                if h:
                    hash_page_occ[h].add(p_idx + 1)
                    hash_bboxes[h].append((bbox[0] / pw, bbox[1] / ph, bbox[2] / pw, bbox[3] / ph))

        repeated_hashes: Set[str] = set()
        if total_pages >= 4:
            for h, pages_set in hash_page_occ.items():
                if len(pages_set) / total_pages >= 0.5:
                    boxes = hash_bboxes[h]
                    x0s = [b[0] for b in boxes]
                    y0s = [b[1] for b in boxes]
                    if (max(x0s) - min(x0s)) <= 0.08 and (max(y0s) - min(y0s)) <= 0.08:
                        repeated_hashes.add(h)

        # Pass 2: Extract pages, headings, math crops, and images
        slides_ast: List[SlideDocument] = []
        issues: List[IssueDraft] = []
        unique_hashes_seen: Set[str] = set()
        stats = InspectionStats(total_slides=total_pages)

        auditable_elements = 0
        passed_elements = 0

        for p_idx in range(total_pages):
            page_num = p_idx + 1
            page = doc[p_idx]
            pw = max(page.rect.width, 1.0)
            ph = max(page.rect.height, 1.0)
            page_area = pw * ph

            text_dict = page.get_text("dict")
            raw_blocks = text_dict.get("blocks", [])

            # Candidate heading detection from top 40% largest font span
            top_candidates: List[Tuple[float, float, str]] = []
            plain_page_texts: List[str] = []
            math_counter = 0
            pic_counter = 0
            blocks: List[SlideBlock] = []
            slide_has_issues = False
            total_text_chars = 0

            # Pre-collect plain text for page context
            for blk in raw_blocks:
                if blk.get("type") != 0:
                    continue
                b_bbox = blk.get("bbox", (0, 0, 0, 0))
                b_lines = []
                max_span_sz = 0.0
                for line in blk.get("lines", []):
                    line_txt = "".join(sp.get("text", "") for sp in line.get("spans", [])).strip()
                    for sp in line.get("spans", []):
                        max_span_sz = max(max_span_sz, float(sp.get("size", 0.0)))
                    if line_txt:
                        b_lines.append(line_txt)
                joined_b = " ".join(b_lines).strip()
                if joined_b:
                    total_text_chars += len(joined_b)
                    plain_page_texts.append(joined_b)
                    if b_bbox[1] <= 0.42 * ph and len(joined_b) >= 2 and not re.fullmatch(r"\d+", joined_b):
                        top_candidates.append((max_span_sz, b_bbox[1], joined_b))

            title_candidate: Optional[str] = None
            if top_candidates:
                top_candidates.sort(key=lambda item: (-item[0], item[1]))
                title_candidate = top_candidates[0][2][:140]

            page_context = title_candidate or (
                plain_page_texts[0][:140] if plain_page_texts else f"Page {page_num}"
            )

            # Heading audit (PDF pages rarely have native accessible heading structure unless tagged)
            auditable_elements += 1
            if has_any_alt_struct and title_candidate:
                passed_elements += 1
                blocks.append(
                    SlideBlock(
                        element_id=f"p{page_num}-title",
                        block_type="heading",
                        text=title_candidate,
                    )
                )
            else:
                stats.missing_titles += 1
                slide_has_issues = True
                blocks.append(
                    SlideBlock(
                        element_id=f"p{page_num}-title",
                        block_type="heading",
                        text=title_candidate or f"Page {page_num}",
                    )
                )
                issues.append(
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
                    )
                )

            # Inspect text blocks for math / corrupted glyphs vs normal paragraphs
            para_counter = 0
            for blk in raw_blocks:
                if blk.get("type") != 0:
                    continue
                is_math, anomalies, preview = _detect_math_or_corrupted_block(blk)
                if not preview:
                    continue

                if is_math:
                    math_counter += 1
                    eid = f"p{page_num}-math-{math_counter}"
                    bbox = blk.get("bbox", (0, 0, pw, ph))
                    clip = fitz.Rect(
                        max(0.0, bbox[0] - 8.0),
                        max(0.0, bbox[1] - 8.0),
                        min(pw, bbox[2] + 8.0),
                        min(ph, bbox[3] + 8.0),
                    )
                    pix = page.get_pixmap(clip=clip, matrix=fitz.Matrix(3.0, 3.0))
                    png_bytes = pix.tobytes("png")
                    crop_hash = hashlib.sha256(png_bytes).hexdigest()
                    crop_uri = _encode_png_bytes(png_bytes)

                    stats.bitmap_formulas += 1
                    auditable_elements += 1
                    slide_has_issues = True
                    blocks.append(
                        SlideBlock(
                            element_id=eid,
                            block_type="math_block",
                            latex=None,
                        )
                    )
                    issues.append(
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
                                "is_inline": False,
                                "display_mode": "block",
                                "complexity": "expression",
                            },
                            image_sha256=crop_hash,
                            quality_note=",".join(anomalies),
                            context_text=page_context,
                            crop_image_base64=crop_uri,
                            confidence_score=0.0,
                        )
                    )
                else:
                    para_counter += 1
                    blocks.append(
                        SlideBlock(
                            element_id=f"p{page_num}-p-{para_counter}",
                            block_type="paragraph",
                            text=preview,
                        )
                    )

            # Inspect embedded images
            max_img_coverage = 0.0
            non_dec_images = 0
            for info in page.get_image_info(xrefs=True):
                bbox = info.get("bbox", (0, 0, 0, 0))
                bw = bbox[2] - bbox[0]
                bh = bbox[3] - bbox[1]
                if bw <= 1 or bh <= 1:
                    continue

                coverage = (bw * bh) / page_area
                max_img_coverage = max(max_img_coverage, coverage)

                pic_counter += 1
                eid = f"p{page_num}-pic-{pic_counter}"
                xref = info.get("xref", 0)
                raw_img = xref_bytes_cache.get(xref)
                if raw_img is None:
                    clip = fitz.Rect(bbox) & page.rect
                    raw_img = page.get_pixmap(clip=clip, matrix=fitz.Matrix(2.0, 2.0)).tobytes("png")
                    img_hash = hashlib.sha256(raw_img).hexdigest()
                else:
                    img_hash = xref_hash_cache[xref]

                unique_hashes_seen.add(img_hash)
                stats.total_images += 1

                dec_reasons: List[str] = []
                if bw >= 0.92 * pw and bh >= 0.92 * ph:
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

                auditable_elements += 1
                blocks.append(
                    SlideBlock(
                        element_id=eid,
                        block_type="image",
                        is_decorative=False,
                        image_sha256=img_hash,
                    )
                )

                # Untagged PDFs or PDFs without /Alt entries lack accessible image alt text
                stats.missing_alt += 1
                slide_has_issues = True
                crop_uri = _encode_png_bytes(raw_img)
                issues.append(
                    IssueDraft(
                        element_id=eid,
                        page_number=page_num,
                        issue_type="missing_alt",
                        wcag_ref="1.1.1",
                        extraction_origin="vision_llm_draft",
                        region_meta={
                            "bbox": [round(v, 2) for v in bbox],
                            "xref": xref,
                        },
                        image_sha256=img_hash,
                        suggested_decorative=suggested_dec,
                        quality_note=(
                            "suggested_decorative:" + ",".join(dec_reasons)
                            if suggested_dec
                            else None
                        ),
                        context_text=page_context,
                        crop_image_base64=crop_uri,
                        confidence_score=0.0,
                    )
                )

            # Scanned / Image-only page detection
            if total_text_chars < 15 and (max_img_coverage > 0.6 or non_dec_images > 0):
                stats.image_only_slides += 1
                slide_has_issues = True
                full_pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0)).tobytes("png")
                issues.append(
                    IssueDraft(
                        element_id=f"p{page_num}-image-only",
                        page_number=page_num,
                        issue_type="image_only_slide",
                        wcag_ref="1.1.1",
                        extraction_origin="vision_llm_draft",
                        region_meta={"text_chars": total_text_chars, "coverage": round(max_img_coverage, 2)},
                        image_sha256=hashlib.sha256(full_pix).hexdigest(),
                        context_text=page_context,
                        crop_image_base64=_encode_png_bytes(full_pix),
                    )
                )

            if slide_has_issues:
                stats.slides_with_issues += 1

            slides_ast.append(
                SlideDocument(
                    slide_index=page_num,
                    has_semantic_title=False,
                    title_text=None,
                    title_candidate=title_candidate,
                    blocks=blocks,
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
            file_type="pdf",
            total_slides=total_pages,
            readiness_score_initial=readiness,
            issues_detected=len(issues),
            stats=stats,
            slides=slides_ast,
            issues=issues,
        )
