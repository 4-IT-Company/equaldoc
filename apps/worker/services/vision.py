"""
Selective Multimodal Vision LLM Service & Persistent SHA-256 Disk Cache.

Implements:
- Pay-Only-for-Gaps (EqualDoc.md Section 6.2): called ONLY for non-decorative
  missing_alt and formula_bitmap gaps (never for PPTX native <m:oMath>).
- SHA-256 Deduplication & Disk Cache (Risk R-05 & Offline Fallback R-03).
- Gemini REST client (Google AI Studio Pay-As-You-Go) with structured JSON.
- Deterministic 'mock' mode when GEMINI_API_KEY is unset or VISION_PROVIDER=mock.
- 1x Temml self-correction retry endpoint helper.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import time
from contextvars import ContextVar
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple
import httpx

from config import Settings, settings as default_settings
from schemas import IssueDraft

# NVDA skips "-" and "^" in ordinary text at its default settings, so "4 - x^2" is heard as "4 x 2".
WORDS_FOR_MATH = (
    'In "{fields}", write maths in words in the same language: "4 minus x squared" or '
    '"4 minus x kuadrat", never "4 - x^2" or "4 - x squared". '
    'Never use "-" as a minus sign or "^" there: screen readers skip them.'
)

# A context such as "Slide 11" has no language, and the model then sometimes guessed Indonesian.
SLIDE_LANGUAGE = (
    "Write every description in the language of the context. If the context has no clear language, such as "
    '"Slide 11", use the language of the words in the image. If that is unclear too, use English.\n'
)

logger = logging.getLogger("equadoc-worker.vision")


def _split_data_uri(data_uri: str) -> Tuple[str, str]:
    """Extract (mime_type, raw_base64) from a data URI string."""
    if data_uri.startswith("data:") and ";base64," in data_uri:
        header, b64 = data_uri.split(";base64,", 1)
        mime = header[5:] or "image/png"
        return mime, b64
    return "image/png", data_uri


def _sanitize_latex_str(raw: str) -> str:
    s = (raw or "").strip()
    # Strip markdown fences or $$ wrappers if LLM included them
    s = re.sub(r"^```(?:latex|tex)?\s*", "", s)
    s = re.sub(r"\s*```$", "", s)
    s = s.strip()
    if s.startswith("$$") and s.endswith("$$") and len(s) >= 4:
        s = s[2:-2].strip()
    elif s.startswith("$") and s.endswith("$") and len(s) >= 2:
        s = s[1:-1].strip()
    elif s.startswith(r"\[") and s.endswith(r"\]") and len(s) >= 4:
        s = s[2:-2].strip()
    elif s.startswith(r"\(") and s.endswith(r"\)") and len(s) >= 4:
        s = s[2:-2].strip()
    return s.strip()


def _escape_latex_backslashes(text: str) -> str:
    """Gemini sometimes writes LaTeX in JSON with single backslashes.

    `\\int` is then invalid JSON and `\\frac` silently becomes a form feed. Double every backslash
    that is not already escaping a backslash or a quote.
    """
    return re.sub(r'\\([\\"])|\\', lambda m: m.group(0) if m.group(1) else "\\\\", text)


RETRY_STATUS = {429, 500, 502, 503, 504}
FIGURE_KINDS = {"diagram", "chart", "photo", "qr_code", "formula", "table", "decorative", "other"}


class RateLimited(Exception):
    """Gemini refused a call for quota. Batch drafting stops here instead of retrying."""

    def __init__(self, retry_after: float, daily: bool) -> None:
        super().__init__("quota_exceeded")
        self.retry_after = retry_after
        self.daily = daily


# Set while a client-paced batch runs: the caller waits out the quota, so the worker must not.
_STOP_ON_QUOTA: ContextVar[bool] = ContextVar("stop_on_quota", default=False)


def _rate_limit_from(resp: httpx.Response) -> RateLimited:
    """Read how long to wait, and whether a per-day quota ran out, from a 429 response."""
    wait = 20.0
    daily = False
    try:
        wait = float(resp.headers.get("retry-after", ""))
    except ValueError:
        pass
    try:
        for detail in resp.json().get("error", {}).get("details", []):
            delay = str(detail.get("retryDelay", ""))
            if re.fullmatch(r"\d+(?:\.\d+)?s", delay):
                wait = float(delay[:-1])
            daily = daily or any("PerDay" in str(v.get("quotaId", "")) for v in detail.get("violations", []))
    except (ValueError, AttributeError, TypeError):
        pass
    return RateLimited(min(max(wait, 1.0), 90.0), daily)


def vision_error_code(exc: BaseException) -> str:
    """Short, secret-free reason for a failed Vision call (stored in quality_note, shown to reviewers)."""
    if isinstance(exc, RateLimited):
        return "quota_exceeded"
    if isinstance(exc, httpx.HTTPStatusError):
        code = exc.response.status_code
        return "quota_exceeded" if code == 429 else f"http_{code}"
    if isinstance(exc, httpx.TimeoutException):
        return "timeout"
    if isinstance(exc, (json.JSONDecodeError, KeyError, IndexError, ValueError)):
        return "bad_response"
    return type(exc).__name__


ALT_TEXT_TASK = "alt_text_v3"  # v3: maths in words, explicit language
CHART_TYPES = {"bar", "line", "pie", "scatter", "other"}
_NUMBER_RE = re.compile(r"^[~≈±+\-−]?\s*(?:Rp|US\$|\$|€)?\s*\d[\d.,\s]*\s*(?:%|[A-Za-z€$/]+)?$")


def _is_numeric_cell(value: str) -> bool:
    return bool(_NUMBER_RE.match(value.strip()))


def normalize_chart_table(raw: Dict[str, Any]) -> Dict[str, Any]:
    """
    Validate a chart-to-table draft (P1-01) so the web can render
    <table><caption><th scope="col"> safely:
    - headers: non-empty strings, at least 2 columns;
    - rows: rectangular (padded / truncated to the header width), empty rows dropped;
    - value columns should be mostly numeric, otherwise the draft is flagged.
    Values keep the chart's own formatting (e.g. Indonesian "1.234,5"), only
    whitespace and the Unicode minus are normalised.
    """
    notes: List[str] = []
    headers = [re.sub(r"\s+", " ", str(h or "")).strip() for h in (raw.get("headers") or [])]
    rows_in = raw.get("rows") or []
    # The header row defines the table width; without usable headers, the widest row does.
    width = len(headers) if len(headers) >= 2 else max([len(r) for r in rows_in if isinstance(r, list)] + [0])
    if width < 2:
        width = 2
        notes.append("fewer_than_two_columns")
    if len(headers) < width:
        notes.append("missing_headers")
    headers = (headers + [""] * width)[:width]
    headers = [h or (f"Column {i + 1}" if i else "Category") for i, h in enumerate(headers)]

    rows: List[List[str]] = []
    ragged = False
    for r in rows_in:
        if not isinstance(r, list):
            continue
        cells = [re.sub(r"\s+", " ", str(c if c is not None else "")).replace("−", "-").strip() for c in r]
        if not any(cells):
            continue
        if len(cells) != width:
            ragged = True
        rows.append((cells + [""] * width)[:width])
    if ragged:
        notes.append("ragged_rows_fixed")
    if not rows:
        notes.append("no_rows")

    value_cells = [c for row in rows for c in row[1:] if c]
    if value_cells and sum(_is_numeric_cell(c) for c in value_cells) / len(value_cells) < 0.6:
        notes.append("values_not_numeric")
    if any(c.startswith(("~", "≈")) for c in value_cells):
        notes.append("estimated_values")
    if any(not c for row in rows for c in row[1:]):
        notes.append("empty_cells")

    try:
        confidence = float(raw.get("confidence", 0.0))
    except (TypeError, ValueError):
        confidence = 0.0
    chart_type = str(raw.get("chart_type") or "other").lower()
    caption = re.sub(r"\s+", " ", str(raw.get("caption") or "")).strip() or "Data chart"
    # Estimated or missing numbers must be confirmed by a person before publishing.
    blocking = {
        "no_rows", "fewer_than_two_columns", "missing_headers", "values_not_numeric", "estimated_values", "empty_cells",
    }
    needs_manual = bool(blocking & set(notes)) or confidence < 0.5
    return {
        "caption": caption,
        "chart_type": chart_type if chart_type in CHART_TYPES else "other",
        "headers": headers,
        "rows": rows,
        "confidence": max(0.0, min(confidence, 1.0)),
        "needs_manual_edit": needs_manual,
        "note": ",".join(notes) or None,
    }


class VisionCache:
    """Thread/async-safe persistent JSON cache keyed by (task, provider, model, sha256)."""

    def __init__(self, cache_dir: Path) -> None:
        self.cache_dir = cache_dir
        self.cache_file = cache_dir / "vision_cache.json"
        self._lock = asyncio.Lock()
        self._data: Dict[str, Dict[str, Any]] = {}
        self._loaded = False

    def _ensure_loaded(self) -> None:
        if self._loaded:
            return
        if self.cache_file.exists():
            try:
                self._data = json.loads(self.cache_file.read_text(encoding="utf-8"))
            except Exception as exc:
                logger.warning(f"Failed reading vision cache, starting fresh: {exc}")
                self._data = {}
        self._loaded = True

    def _persist(self) -> None:
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        tmp_path = self.cache_file.with_suffix(".tmp")
        tmp_path.write_text(
            json.dumps(self._data, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        os.replace(tmp_path, self.cache_file)

    @staticmethod
    def make_key(task: str, provider: str, model: str, sha256: str) -> str:
        return f"{task}:{provider}:{model}:{sha256}"

    async def get(self, key: str) -> Optional[Dict[str, Any]]:
        async with self._lock:
            self._ensure_loaded()
            val = self._data.get(key)
            return dict(val) if val is not None else None

    async def set(self, key: str, value: Dict[str, Any]) -> None:
        async with self._lock:
            self._ensure_loaded()
            self._data[key] = value
            self._persist()


class VisionService:
    """Async Vision LLM orchestrator supporting Gemini (model from VISION_MODEL) and offline mock mode."""

    def __init__(self, cfg: Settings = default_settings) -> None:
        self.cfg = cfg
        self.cache = VisionCache(cfg.cache_dir_path)
        self._semaphore = asyncio.Semaphore(max(1, cfg.vision_max_concurrency))
        # Running token totals for this service instance, per task (from Gemini usageMetadata).
        self.usage: Dict[str, Dict[str, int]] = {}

    def _record_usage(self, task: str, meta: Dict[str, Any], model: Optional[str] = None) -> None:
        prompt_tokens = int(meta.get("promptTokenCount") or 0)
        output_tokens = int(meta.get("candidatesTokenCount") or 0)
        thought_tokens = int(meta.get("thoughtsTokenCount") or 0)
        row = self.usage.setdefault(task, {"calls": 0, "input": 0, "output": 0, "thoughts": 0})
        row["calls"] += 1
        row["input"] += prompt_tokens
        row["output"] += output_tokens
        row["thoughts"] += thought_tokens
        logger.info(
            f"gemini_usage task={task} model={model or self.model} input={prompt_tokens} "
            f"output={output_tokens} thoughts={thought_tokens}"
        )

    @property
    def provider(self) -> str:
        return self.cfg.effective_vision_provider

    @property
    def model(self) -> str:
        return self.cfg.vision_model

    async def _call_gemini_json(
        self, prompt: str, crop_data_uri: Optional[str] = None, task: str = "other"
    ) -> Dict[str, Any]:
        """Primary model first; if it stays overloaded or times out, the fallback model once.

        A fallback draft is cached under the primary model's key like any other draft: it is
        still a draft a person reviews, and caching it avoids paying for it again.
        """
        try:
            return await self._call_model(self.model, self.cfg.vision_thinking_level, prompt, crop_data_uri, task)
        except (httpx.HTTPStatusError, httpx.TimeoutException) as exc:
            fallback = (self.cfg.vision_fallback_model or "").strip()
            overloaded = isinstance(exc, httpx.TimeoutException) or exc.response.status_code in RETRY_STATUS
            if not fallback or fallback == self.model or not overloaded:
                raise
            logger.warning(
                f"gemini_fallback task={task} from={self.model} to={fallback} reason={vision_error_code(exc)}"
            )
            return await self._call_model(
                fallback, self.cfg.vision_fallback_thinking_level, prompt, crop_data_uri, task
            )

    async def _call_model(
        self, model: str, thinking_level: str, prompt: str, crop_data_uri: Optional[str], task: str
    ) -> Dict[str, Any]:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent"
        )
        parts: List[Dict[str, Any]] = [{"text": prompt}]
        if crop_data_uri:
            mime, b64 = _split_data_uri(crop_data_uri)
            parts.append({"inline_data": {"mime_type": mime, "data": b64}})

        payload = {
            "contents": [{"parts": parts}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": 0.1,
            },
        }
        level = (thinking_level or "").strip().lower()
        if level:
            payload["generationConfig"]["thinkingConfig"] = {"thinkingLevel": level}

        # The key travels in a header, never in the URL: httpx error messages quote the URL,
        # and those messages end up in logs.
        headers = {"x-goog-api-key": self.cfg.gemini_api_key or ""}
        async with self._semaphore:
            async with httpx.AsyncClient(timeout=self.cfg.vision_timeout_seconds) as client:
                for attempt in range(3):
                    resp = await client.post(url, json=payload, headers=headers)
                    if resp.status_code == 429 and _STOP_ON_QUOTA.get():
                        raise _rate_limit_from(resp)
                    if resp.status_code in RETRY_STATUS and attempt < 2:
                        # Quota (429) or overload (5xx): back off, honouring a short Retry-After.
                        try:
                            wait = min(float(resp.headers.get("retry-after", "")), 10.0)
                        except ValueError:
                            wait = 2.0 * (attempt + 1) ** 2
                        await asyncio.sleep(wait)
                        continue
                    resp.raise_for_status()
                    break
                body = resp.json()

        self._record_usage(task, body.get("usageMetadata") or {}, model)
        candidates = body.get("candidates") or []
        if not candidates:
            raise ValueError(f"Gemini returned empty candidates: {body}")
        text = candidates[0]["content"]["parts"][0]["text"]
        # Walkthrough replies are always repaired: their prose never needs a \\n or \\t escape.
        if task != "walkthrough":
            try:
                return json.loads(text)
            except json.JSONDecodeError:
                pass  # usually single-backslash LaTeX; repair it rather than lose the draft
        return json.loads(_escape_latex_backslashes(text))

    async def draft_alt_text(
        self, crop_data_uri: str, image_sha256: Optional[str], context_text: str
    ) -> Tuple[Dict[str, Any], bool]:
        """Return (result_dict, was_cache_hit)."""
        prov = self.provider
        if image_sha256:
            key = VisionCache.make_key(ALT_TEXT_TASK, prov, self.model, image_sha256)
            cached = await self.cache.get(key)
            if cached is not None:
                return cached, True

        if prov == "mock":
            ctx = (context_text or "STEM lecture slide").strip()
            result = {
                "alt_text": f"[Mock Draft] Technical diagram illustrating {ctx[:80]}.",
                "long_description": [],
                "figure_kind": "diagram",
                "is_formula_image": False,
                "latex": None,
                "confidence": 0.75,
            }
        else:
            prompt = (
                "You are an accessibility specialist writing alt-text for visually impaired "
                "STEM university students.\n"
                f"Slide/page context: {context_text or 'STEM lecture material'}\n"
                + SLIDE_LANGUAGE
                + "Analyze this image and return strictly valid JSON with keys:\n"
                '- "alt_text": concise, objective description, at most 150 characters, stating what the figure '
                'shows and its main point, without starting with "Image showing" or "Gambar menunjukkan".\n'
                '- "long_description": list of short strings for figures with structure (diagram stages, '
                "flow steps, chart series and key values) in reading order; empty list for simple images.\n"
                '- "figure_kind": one of "diagram", "chart", "photo", "qr_code", "formula", "table", '
                '"decorative", "other". Use "chart" only for data charts (bar, line, pie, scatter) whose values '
                'can be tabulated. Use "decorative" only for ornaments that carry no information for the '
                "lesson: stickers, doodles, tape strips, blank shapes, background textures, generic clip-art. "
                'For "decorative", set "alt_text" to an empty string.\n'
                '- "is_formula_image": true ONLY if the image is purely a mathematical equation/formula.\n'
                '- "latex": clean Temml-compatible LaTeX (no $ or $$ wrappers) if is_formula_image is true, else null.\n'
                '- "confidence": float between 0.0 and 1.0.\n'
                + WORDS_FOR_MATH.format(fields='alt_text" and "long_description')
            )
            result = await self._call_gemini_json(prompt, crop_data_uri, task="alt_text")
            if result.get("latex"):
                result["latex"] = _sanitize_latex_str(result["latex"])
            if not isinstance(result.get("long_description"), list):
                result["long_description"] = []

        if image_sha256:
            await self.cache.set(
                VisionCache.make_key(ALT_TEXT_TASK, prov, self.model, image_sha256),
                result,
            )
        return result, False

    async def draft_bitmap_formula(
        self, crop_data_uri: str, image_sha256: Optional[str], context_text: str
    ) -> Tuple[Dict[str, Any], bool]:
        """Return (result_dict, was_cache_hit)."""
        prov = self.provider
        if image_sha256:
            key = VisionCache.make_key("formula_bitmap", prov, self.model, image_sha256)
            cached = await self.cache.get(key)
            if cached is not None:
                return cached, True

        if prov == "mock":
            ctx_low = (context_text or "").lower()
            if "integral" in ctx_low or "luas" in ctx_low or "calculus" in ctx_low:
                latex = r"\int_{0}^{1} 3x\,dx + \int_{1}^{2} (4 - x^{2})\,dx = \frac{19}{6}"
            elif "rsa" in ctx_low or "mod" in ctx_low or "kripto" in ctx_low:
                latex = r"c_{i} \equiv m_{i}^{e} \pmod{n}"
            else:
                latex = r"x = \frac{-b \pm \sqrt{b^{2} - 4ac}}{2a}"
            result = {
                "latex": latex,
                "confidence": 0.7,
                "notes": "mock_vision_draft",
            }
        else:
            prompt = (
                "Transcribe the mathematical formula shown in this cropped image into clean, "
                "standard LaTeX compatible with Temml/KaTeX.\n"
                f"Context: {context_text or 'STEM equation'}\n"
                "Rules:\n"
                "1. Output ONLY pure LaTeX without $, $$, \\[, \\], or \\begin{equation} wrappers.\n"
                "2. Preserve exact subscripts, superscripts, limits, inequalities (<= vs <), and signs.\n"
                "Return strict JSON: {\"latex\": string, \"confidence\": number, \"notes\": string}."
            )
            result = await self._call_gemini_json(prompt, crop_data_uri, task="formula_bitmap")
            result["latex"] = _sanitize_latex_str(result.get("latex", ""))

        if image_sha256:
            await self.cache.set(
                VisionCache.make_key("formula_bitmap", prov, self.model, image_sha256),
                result,
            )
        return result, False

    async def draft_page_ocr(
        self, page_data_uri: str, image_sha256: Optional[str], context_text: str
    ) -> Tuple[Dict[str, Any], bool]:
        """
        OCR + structure draft for scanned / image-only pages.
        Returns ({text_blocks, alt_text, has_formula, latex, confidence}, was_cache_hit).
        """
        prov = self.provider
        key = VisionCache.make_key("page_ocr_v2", prov, self.model, image_sha256) if image_sha256 else None
        if key:
            cached = await self.cache.get(key)
            if cached is not None:
                return cached, True

        if prov == "mock":
            ctx = (context_text or "Scanned page").strip()
            result: Dict[str, Any] = {
                "text_blocks": [
                    {"type": "heading", "text": f"[Mock OCR] {ctx[:80]}"},
                    {"type": "paragraph", "text": "[Mock OCR] Body text recognised from the scanned page."},
                ],
                "alt_text": f"[Mock Draft] Scanned page about {ctx[:80]}.",
                "has_formula": False,
                "latex": None,
                "confidence": 0.6,
            }
        else:
            prompt = (
                "This is a scanned or image-only page from university lecture material. "
                "Transcribe it for a screen reader user.\n"
                f"Context: {context_text or 'lecture page'}\n"
                + SLIDE_LANGUAGE
                + "Return strict JSON with keys:\n"
                '- "text_blocks": list of {"type": "heading"|"paragraph"|"list_item"|"formula", "text": string} '
                "in reading order, transcribed verbatim in the original language except for maths symbols; "
                "for formulas put LaTeX (no $ wrappers) in text.\n"
                '- "alt_text": one sentence (max 150 characters) summarising the page.\n'
                '- "has_formula": boolean.\n'
                '- "latex": the main displayed formula as LaTeX if any, else null.\n'
                '- "confidence": float 0.0-1.0.\n'
                + WORDS_FOR_MATH.format(fields='alt_text" and in the "text" of every block except "formula')
            )
            result = await self._call_gemini_json(prompt, page_data_uri, task="page_ocr")
            blocks = result.get("text_blocks")
            if not isinstance(blocks, list):
                blocks = []
            clean_blocks = []
            for b in blocks:
                if isinstance(b, dict) and str(b.get("text", "")).strip():
                    btype = b.get("type") if b.get("type") in ("heading", "paragraph", "list_item", "formula") else "paragraph"
                    text = str(b["text"]).strip()
                    clean_blocks.append({"type": btype, "text": _sanitize_latex_str(text) if btype == "formula" else text})
            result["text_blocks"] = clean_blocks
            if result.get("latex"):
                result["latex"] = _sanitize_latex_str(str(result["latex"]))

        if key:
            await self.cache.set(key, result)
        return result, False

    async def extract_chart_table(
        self, chart_data_uri: str, image_sha256: Optional[str], context_text: str = ""
    ) -> Tuple[Dict[str, Any], bool]:
        """
        P1-01: read a static chart into a validated semantic table.
        Returns ({caption, headers, rows, chart_type, confidence, needs_manual_edit, note}, was_cache_hit).
        """
        prov = self.provider
        key = VisionCache.make_key("chart_table", prov, self.model, image_sha256) if image_sha256 else None
        if key:
            cached = await self.cache.get(key)
            if cached is not None:
                return cached, True

        if prov == "mock":
            raw: Dict[str, Any] = {
                "caption": f"[Mock] Data chart: {(context_text or 'chart')[:80]}",
                "chart_type": "bar",
                "headers": ["Category", "Value"],
                "rows": [["A", "10"], ["B", "20"], ["C", "15"]],
                "confidence": 0.5,
            }
        else:
            prompt = (
                "Read this data chart and convert it into a table for blind readers.\n"
                f"Context: {context_text or 'lecture slide'}\n"
                "Rules:\n"
                "1. First column = category / x-axis label; one more column per series (use the legend names).\n"
                "2. Copy numbers exactly as printed on the chart, including units and the decimal separator used. "
                "If a value is not printed, estimate from the axis and prefix it with '~'.\n"
                "3. Caption: one short sentence naming what is measured and the unit.\n"
                "4. Write the caption and headers in the same language as the chart text (Indonesian or English).\n"
                "Return strict JSON: {\"caption\": string, \"chart_type\": \"bar\"|\"line\"|\"pie\"|\"scatter\"|\"other\", "
                "\"headers\": [string], \"rows\": [[string]], \"confidence\": number}."
            )
            raw = await self._call_gemini_json(prompt, chart_data_uri, task="chart_table")

        result = normalize_chart_table(raw)
        if key:
            await self.cache.set(key, result)
        return result, False

    async def retry_formula_latex(
        self,
        failed_latex: str,
        temml_error: str,
        crop_data_uri: Optional[str] = None,
        context_text: Optional[str] = None,
    ) -> Tuple[str, bool, str]:
        """
        Execute max 1x self-correction retry using the exact Temml parser error.
        Returns (corrected_latex, needs_manual_edit, note).
        """
        prov = self.provider
        if prov == "mock":
            fixed = _sanitize_latex_str(failed_latex)
            # Balance unclosed braces as a lightweight mock fix
            open_b = fixed.count("{")
            close_b = fixed.count("}")
            if open_b > close_b:
                fixed += "}" * (open_b - close_b)
            elif close_b > open_b:
                fixed = "{" * (close_b - open_b) + fixed
            return fixed, False, f"mock_retry_applied_for: {temml_error[:80]}"

        prompt = (
            "The following LaTeX expression failed to compile in the Temml MathML engine.\n"
            f"Failed LaTeX: {failed_latex}\n"
            f"Temml Error: {temml_error}\n"
            f"Context: {context_text or 'STEM equation'}\n"
            "Fix the LaTeX syntax error while faithfully preserving the mathematical expression "
            "(use the attached image crop if provided). Do NOT wrap in $ or $$.\n"
            "Return strict JSON: {\"corrected_latex\": string, \"note\": string}."
        )
        try:
            res = await self._call_gemini_json(prompt, crop_data_uri, task="retry_formula")
            corrected = _sanitize_latex_str(res.get("corrected_latex", ""))
            if not corrected:
                return failed_latex, True, "Empty correction returned by Gemini"
            return corrected, False, res.get("note", "gemini_self_corrected")
        except Exception as exc:
            reason = vision_error_code(exc)
            logger.warning(f"Vision retry_formula failed: {reason}")
            return failed_latex, True, f"Retry API error: {reason}"

    async def draft_walkthrough(self, latex: str, context_text: Optional[str] = None) -> List[Dict[str, str]]:
        """Draft solution steps for one equation. The mock provider drafts nothing rather than invent."""
        if self.provider == "mock":
            return []
        prompt = (
            "A student who cannot see the slide wants to follow the reasoning behind this equation.\n"
            f"Equation (LaTeX): {latex}\n"
            f"Slide context: {context_text or 'none'}\n"
            "Break it into 2 to 6 steps. Each step has 'reason', one or two plain English sentences saying "
            "what changes and why, and 'latex', the expression for that step without $ signs.\n"
            "Use only what the equation and context support. If they do not support a derivation, "
            "explain the parts of the equation instead. Do not invent data.\n"
            + WORDS_FOR_MATH.format(fields="reason") + "\n"
            "Return strict JSON: {\"steps\": [{\"reason\": string, \"latex\": string}]}."
        )
        res = await self._call_gemini_json(prompt, None, task="walkthrough")
        steps = res.get("steps")
        if not isinstance(steps, list):
            return []
        return [
            {"reason": str(s.get("reason", "")).strip(), "latex": _sanitize_latex_str(str(s.get("latex", "")))}
            for s in steps[:12]
            if isinstance(s, dict)
        ]

    @staticmethod
    def group_issues(issues: List[IssueDraft]) -> Dict[Tuple[str, str], List[IssueDraft]]:
        """Issues that need a Vision draft, grouped so identical pictures are sent once."""
        # Group eligible issues by (task, image_sha256 or element_id)
        groups: Dict[Tuple[str, str], List[IssueDraft]] = {}
        for issue in issues:
            if issue.suggested_decorative or not issue.crop_image_base64:
                continue
            if issue.issue_type == "image_only_slide":
                key = ("page_ocr", issue.image_sha256 or issue.element_id)
                groups.setdefault(key, []).append(issue)
            elif issue.issue_type == "missing_alt":
                key = ("alt_text", issue.image_sha256 or issue.element_id)
                groups.setdefault(key, []).append(issue)
            elif issue.issue_type == "formula_bitmap":
                key = ("formula_bitmap", issue.image_sha256 or issue.element_id)
                groups.setdefault(key, []).append(issue)
        return groups

    async def draft_batch(self, issues: List[IssueDraft]) -> Tuple[List[str], Optional[RateLimited]]:
        """
        Draft a small batch and stop at the first quota refusal.
        Returns the element ids left undrafted by the quota, and the refusal itself.
        """
        token = _STOP_ON_QUOTA.set(True)
        try:
            limited: List[RateLimited] = []
            left: List[str] = []
            await self.enrich_issues(issues, on_rate_limit=lambda exc, grp: (
                limited.append(exc), left.extend(i.element_id for i in grp)
            ))
            worst = max(limited, key=lambda e: (e.daily, e.retry_after), default=None)
            return left, worst
        finally:
            _STOP_ON_QUOTA.reset(token)

    async def enrich_issues(
        self,
        issues: List[IssueDraft],
        on_rate_limit: Optional[Callable[[RateLimited, List[IssueDraft]], Any]] = None,
    ) -> Tuple[int, int]:
        """
        Enrich ONLY non-decorative missing_alt and formula_bitmap issues,
        deduplicating identical SHA-256 images within the same document.
        Stops after cfg.vision_budget_seconds so the caller always gets the parsed deck.
        Returns (vision_api_calls, vision_cache_hits).
        """
        groups = self.group_issues(issues)
        if not groups:
            return 0, 0
        deadline = time.monotonic() + self.cfg.vision_budget_seconds

        api_calls = 0
        cache_hits = 0
        quota_failures = 0
        quota_short_circuit = False

        def _mark_group_error(grp_issues: List[IssueDraft], reason: str) -> None:
            for iss in grp_issues:
                iss.needs_manual_edit = True
                iss.quality_note = (
                    f"{iss.quality_note}; vision_error:{reason}"
                    if iss.quality_note
                    else f"vision_error:{reason}"
                )

        async def _process_group(task: str, grp_issues: List[IssueDraft]) -> Tuple[int, int]:
            nonlocal quota_failures, quota_short_circuit
            rep = grp_issues[0]
            if quota_short_circuit:
                _mark_group_error(grp_issues, "quota_exceeded")
                return 0, 0
            try:
                if task == "page_ocr":
                    res, hit = await self.draft_page_ocr(
                        rep.crop_image_base64 or "",
                        rep.image_sha256,
                        rep.context_text or "",
                    )
                    ocr_text = "\n".join(b["text"] for b in res.get("text_blocks", []))
                    for iss in grp_issues:
                        iss.draft_alt_text = res.get("alt_text")
                        iss.region_meta["ocr_text_blocks"] = res.get("text_blocks", [])
                        iss.region_meta["ocr_text"] = ocr_text
                        if res.get("has_formula") and res.get("latex"):
                            iss.draft_latex = str(res["latex"])
                        iss.confidence_score = float(res.get("confidence", 0.6))
                        iss.needs_manual_edit = True  # scanned pages always need a human pass
                    return (0, 1) if hit else (1, 0)
                if task == "alt_text":
                    res, hit = await self.draft_alt_text(
                        rep.crop_image_base64 or "",
                        rep.image_sha256,
                        rep.context_text or "",
                    )
                    calls, hits = (0, 1) if hit else (1, 0)
                    kind = str(res.get("figure_kind") or "").strip().lower().replace(" ", "_")
                    res["figure_kind"] = kind if kind in FIGURE_KINDS else ("other" if kind else None)
                    chart: Optional[Dict[str, Any]] = None
                    if (
                        res.get("figure_kind") == "chart"
                        and not res.get("is_formula_image")
                        and not quota_short_circuit
                    ):
                        chart, chart_hit = await self.extract_chart_table(
                            rep.crop_image_base64 or "", rep.image_sha256, rep.context_text or ""
                        )
                        calls, hits = calls + (0 if chart_hit else 1), hits + (1 if chart_hit else 0)
                    if res.get("figure_kind") == "decorative" and not res.get("is_formula_image"):
                        # Vision sees an ornament: suggest "mark decorative" instead of an alt draft.
                        for iss in grp_issues:
                            iss.suggested_decorative = True
                            iss.draft_alt_text = None
                            iss.region_meta["figure_kind"] = "decorative"
                            iss.quality_note = "; ".join(
                                n for n in (iss.quality_note, "suggested_decorative:vision_ornament") if n
                            )
                            iss.confidence_score = float(res.get("confidence", 0.8))
                        return calls, hits
                    for iss in grp_issues:
                        if res.get("is_formula_image") and res.get("latex"):
                            iss.issue_type = "formula_bitmap"
                            iss.wcag_ref = "1.3.1"
                            iss.draft_latex = str(res["latex"])
                        elif chart is not None:
                            # P1-01: data chart -> semantic table draft for /review.
                            iss.issue_type = "chart_image"
                            iss.region_meta["chart_table"] = chart
                            iss.needs_manual_edit = bool(chart.get("needs_manual_edit"))
                        iss.draft_alt_text = res.get("alt_text")
                        if res.get("long_description"):
                            iss.region_meta["long_description"] = res["long_description"]
                        if res.get("figure_kind"):
                            iss.region_meta["figure_kind"] = res["figure_kind"]
                        iss.confidence_score = float(res.get("confidence", 0.8))
                    return calls, hits
                else:
                    res, hit = await self.draft_bitmap_formula(
                        rep.crop_image_base64 or "",
                        rep.image_sha256,
                        rep.context_text or "",
                    )
                    for iss in grp_issues:
                        iss.draft_latex = str(res.get("latex", ""))
                        iss.confidence_score = float(res.get("confidence", 0.75))
                        if not iss.draft_latex:
                            iss.needs_manual_edit = True
                return (0, 1) if hit else (1, 0)
            except Exception as exc:
                if isinstance(exc, RateLimited) and on_rate_limit is not None:
                    on_rate_limit(exc, grp_issues)
                    return 0, 0
                reason = vision_error_code(exc)
                if reason == "quota_exceeded":
                    quota_failures += 1
                    if quota_failures >= 2:
                        quota_short_circuit = True
                logger.warning(f"Vision enrichment failed for {rep.element_id}: {reason}")
                _mark_group_error(grp_issues, reason)
                return 0, 0

        async def _within_budget(task: str, grp: List[IssueDraft]) -> Tuple[int, int]:
            try:
                return await asyncio.wait_for(
                    _process_group(task, grp), timeout=max(deadline - time.monotonic(), 0.01)
                )
            except asyncio.TimeoutError:
                _mark_group_error(grp, "time_limit")
                return 0, 0

        results = await asyncio.gather(
            *[_within_budget(task, grp) for (task, _), grp in groups.items()]
        )
        for c, h in results:
            api_calls += c
            cache_hits += h

        return api_calls, cache_hits
