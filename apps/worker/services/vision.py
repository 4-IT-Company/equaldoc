"""
Selective Multimodal Vision LLM Service & Persistent SHA-256 Disk Cache.

Implements:
- Pay-Only-for-Gaps (Equadoc.md Section 6.2): called ONLY for non-decorative
  missing_alt and formula_bitmap gaps (never for PPTX native <m:oMath>).
- SHA-256 Deduplication & Disk Cache (Risk R-05 & Offline Fallback R-03).
- Gemini 2.5 Flash REST client (Google AI Studio Pay-As-You-Go) with structured JSON.
- Deterministic 'mock' mode when GEMINI_API_KEY is unset or VISION_PROVIDER=mock.
- 1x Temml self-correction retry endpoint helper.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import httpx

from config import Settings, settings as default_settings
from schemas import IssueDraft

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
    """Async Vision LLM orchestrator supporting Gemini 2.5 Flash and offline mock mode."""

    def __init__(self, cfg: Settings = default_settings) -> None:
        self.cfg = cfg
        self.cache = VisionCache(cfg.cache_dir_path)
        self._semaphore = asyncio.Semaphore(max(1, cfg.vision_max_concurrency))

    @property
    def provider(self) -> str:
        return self.cfg.effective_vision_provider

    @property
    def model(self) -> str:
        return self.cfg.vision_model

    async def _call_gemini_json(
        self, prompt: str, crop_data_uri: Optional[str] = None
    ) -> Dict[str, Any]:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.cfg.gemini_api_key}"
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

        async with self._semaphore:
            async with httpx.AsyncClient(timeout=self.cfg.vision_timeout_seconds) as client:
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                body = resp.json()

        candidates = body.get("candidates") or []
        if not candidates:
            raise ValueError(f"Gemini returned empty candidates: {body}")
        text = candidates[0]["content"]["parts"][0]["text"]
        return json.loads(text)

    async def draft_alt_text(
        self, crop_data_uri: str, image_sha256: Optional[str], context_text: str
    ) -> Tuple[Dict[str, Any], bool]:
        """Return (result_dict, was_cache_hit)."""
        prov = self.provider
        if image_sha256:
            key = VisionCache.make_key("alt_text", prov, self.model, image_sha256)
            cached = await self.cache.get(key)
            if cached is not None:
                return cached, True

        if prov == "mock":
            ctx = (context_text or "STEM lecture slide").strip()
            result = {
                "alt_text": f"[Mock Draft] Technical diagram illustrating {ctx[:80]}.",
                "is_formula_image": False,
                "latex": None,
                "confidence": 0.75,
            }
        else:
            prompt = (
                "You are an accessibility specialist writing alt-text for visually impaired "
                "STEM university students.\n"
                f"Slide/page context: {context_text or 'STEM lecture material'}\n"
                "Analyze this image and return strictly valid JSON with keys:\n"
                '- "alt_text": concise, objective technical description in the same language as '
                "the context (Indonesian or English), 1-3 sentences, describing structure/labels/relationships "
                'without starting with "Image showing" or "Gambar menunjukkan".\n'
                '- "is_formula_image": true ONLY if the image is purely a mathematical equation/formula.\n'
                '- "latex": clean Temml-compatible LaTeX (no $ or $$ wrappers) if is_formula_image is true, else null.\n'
                '- "confidence": float between 0.0 and 1.0.'
            )
            result = await self._call_gemini_json(prompt, crop_data_uri)
            if result.get("latex"):
                result["latex"] = _sanitize_latex_str(result["latex"])

        if image_sha256:
            await self.cache.set(
                VisionCache.make_key("alt_text", prov, self.model, image_sha256),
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
                latex = r"\int_{0}^{1} 3x\,dx + \int_{1}^{3} (4 - x^{2})\,dx = \frac{19}{6}"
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
            result = await self._call_gemini_json(prompt, crop_data_uri)
            result["latex"] = _sanitize_latex_str(result.get("latex", ""))

        if image_sha256:
            await self.cache.set(
                VisionCache.make_key("formula_bitmap", prov, self.model, image_sha256),
                result,
            )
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
            res = await self._call_gemini_json(prompt, crop_data_uri)
            corrected = _sanitize_latex_str(res.get("corrected_latex", ""))
            if not corrected:
                return failed_latex, True, "Empty correction returned by Gemini"
            return corrected, False, res.get("note", "gemini_self_corrected")
        except Exception as exc:
            logger.warning(f"Vision retry_formula failed: {exc}")
            return failed_latex, True, f"Retry API error: {exc}"

    async def enrich_issues(self, issues: List[IssueDraft]) -> Tuple[int, int]:
        """
        Enrich ONLY non-decorative missing_alt and formula_bitmap issues,
        deduplicating identical SHA-256 images within the same document.
        Returns (vision_api_calls, vision_cache_hits).
        """
        # Group eligible issues by (task, image_sha256 or element_id)
        groups: Dict[Tuple[str, str], List[IssueDraft]] = {}
        for issue in issues:
            if issue.suggested_decorative or not issue.crop_image_base64:
                continue
            if issue.issue_type == "missing_alt":
                key = ("alt_text", issue.image_sha256 or issue.element_id)
                groups.setdefault(key, []).append(issue)
            elif issue.issue_type == "formula_bitmap":
                key = ("formula_bitmap", issue.image_sha256 or issue.element_id)
                groups.setdefault(key, []).append(issue)

        if not groups:
            return 0, 0

        api_calls = 0
        cache_hits = 0

        async def _process_group(task: str, grp_issues: List[IssueDraft]) -> Tuple[int, int]:
            rep = grp_issues[0]
            try:
                if task == "alt_text":
                    res, hit = await self.draft_alt_text(
                        rep.crop_image_base64 or "",
                        rep.image_sha256,
                        rep.context_text or "",
                    )
                    for iss in grp_issues:
                        if res.get("is_formula_image") and res.get("latex"):
                            iss.issue_type = "formula_bitmap"
                            iss.wcag_ref = "1.3.1"
                            iss.draft_latex = str(res["latex"])
                            iss.draft_alt_text = res.get("alt_text")
                        else:
                            iss.draft_alt_text = res.get("alt_text")
                        iss.confidence_score = float(res.get("confidence", 0.8))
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
                logger.warning(f"Vision enrichment failed for {rep.element_id}: {exc}")
                for iss in grp_issues:
                    iss.needs_manual_edit = True
                    iss.quality_note = (
                        f"{iss.quality_note}; vision_error:{exc}"
                        if iss.quality_note
                        else f"vision_error:{exc}"
                    )
                return 0, 0

        results = await asyncio.gather(
            *[_process_group(task, grp) for (task, _), grp in groups.items()]
        )
        for c, h in results:
            api_calls += c
            cache_hits += h

        return api_calls, cache_hits
