# EqualDoc Worker Service (FastAPI)

> **Lead Engineer:** Rayka Dharma Pranandita (Document Parser & Vision Pipeline Engineer)

## Overview
Stateless FastAPI microservice handling document parsing and selective Vision LLM drafting:
1. **OpenXML Parsing (`.pptx`):** Canonical slide order, `<mc:Choice>`-only traversal, `<p:grpSp>` recursion, missing title candidate detection (`WCAG 2.4.6`), missing/low-quality alt-text detection (`WCAG 1.1.1`), SHA-256 deduplication + decorative heuristics, `<a:tbl>` extraction, `<c:chart>` flagging, and deterministic `<m:oMath>` → Temml-compatible LaTeX conversion.
2. **PDF Parsing (`.pdf`):** `PyMuPDF` text/font analysis, PowerPoint PDF corruption detection (`U+0DB1` `න` & PUA glyphs), high-DPI (`216 DPI`) formula region cropping, image extraction, and scanned page flagging.
3. **Selective Vision LLM (`gemini-3.5-flash-lite` by default, set with `VISION_MODEL`; see `evidence/pilot-vision-cost` for the measured cost and quality of each model):** Pay-only-for-gaps enrichment with persistent SHA-256 disk caching (`.cache/vision_cache.json`) and automatic offline `mock` fallback when `GEMINI_API_KEY` is unset.
4. **1x Temml Self-Correction (`/worker/retry-formula`):** Accepts Temml parser errors from Dev A's Node.js validation layer.

## Quick Start (Local Setup)

```powershell
cd apps/worker

# Create & activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Configure environment (copy .env.example -> .env and set GEMINI_API_KEY)
Copy-Item .env.example .env

# Run server with live reload
uvicorn main:app --reload --port 8000
```

Interactive Swagger docs: `http://localhost:8000/docs`

## API Contracts for Dev A (Next.js Integration)

### 1. `GET /health`
Returns active service health and effective vision provider (`gemini` or `mock`):
```json
{
  "status": "healthy",
  "service": "equadoc-worker",
  "version": "1.0.0",
  "vision_provider": "mock",
  "vision_model": "gemini-3.5-flash-lite",
  "auth_required": true
}
```

### 2. `POST /worker/inspect` (`multipart/form-data`)
Form fields: `document_id` (string), `file_type` (`"pptx"` | `"pdf"`), `file` (binary).

Returns `InspectionResult`:
- `slides[]`: Ordered semantic slide AST (`heading`, `paragraph` with `{{math:element_id}}` inline tokens, `math_block`, `image`, `table`, `chart`) so `/api/documents/[docId]/publish` can assemble HTML5 + MathML directly without re-parsing the original file.
- `issues[]`: Review queue items matching `EqualDoc.md` §10 (`element_id`, `page_number`, `issue_type`, `wcag_ref`, `extraction_origin`, `region_meta` including `is_inline`/`complexity`/`paragraph_id`, `crop_image_base64` data URI, `draft_latex`, `draft_alt_text`, `draft_heading`, `suggested_decorative`, `needs_manual_edit`).

### 3. `POST /worker/retry-formula` (`application/json`)
Request:
```json
{
  "issue_id": "uuid-or-element-id",
  "crop_image_base64": "data:image/png;base64,...",
  "failed_latex": "\\frac{1}{2",
  "temml_error": "Expected '}', got 'EOF'",
  "context_text": "Slide 4: Integral"
}
```
Response:
```json
{
  "issue_id": "uuid-or-element-id",
  "corrected_latex": "\\frac{1}{2}",
  "provider": "gemini",
  "needs_manual_edit": false,
  "note": "Closed missing brace"
}
```

### 4. `POST /worker/extract-chart` (`multipart/form-data`)
Form fields: `document_id`, `slide_index` (int), `chart_image` (PNG/JPEG/WebP), optional `context_text`.

Returns a chart → data table draft (Gemini Vision, cached by image SHA-256):
```json
{
  "document_id": "doc-1", "slide_index": 17,
  "caption": "Proyeksi CAPEX per tahun (Rp triliun)",
  "headers": ["Tahun", "Total"],
  "rows": [["2027", "24"], ["2028", "44"]],
  "status": "ok", "chart_type": "bar", "confidence": 0.86,
  "provider": "gemini", "note": null, "image_sha256": "…", "cache_hit": false
}
```
The server squares ragged rows and checks the values. `status` becomes `needs_manual_edit` when the values are
estimated (`~`), cells are empty, headers are missing, values are not numeric, or confidence < 0.5; `note` lists the reasons.

### Optional fields added for PDF accuracy (additive, web types in `apps/web/src/types/worker.ts`)
- `issues[].diagnostic_status`: `corrupted` | `needs_fix` | `clean`
- `stats.diagnostics`: `{corrupted, needs_fix, clean}` per element; readiness = passed checks / all checks (titles, images, formulas, tables, corrupted text; paragraphs are not counted)
- `stats.missing_alt` / `stats.missing_titles` count every image without alt and every untitled page, including those whose issues are folded (image-only pages, repeated ornaments)
- `issue_type: "chart_image"` with `region_meta.chart_table` (same shape as the endpoint above) when Vision classifies a figure as a chart
- `region_meta.long_description` (list of sentences) and `region_meta.figure_kind` for diagrams; `figure_kind: "decorative"` also sets `suggested_decorative: true` and clears `draft_alt_text`
- PPTX and PDF: a decorative picture repeated across slides/pages is reported once, with `region_meta.occurrences` and `region_meta.other_slides`
- PDF: a page that is one full-page image yields a single `image_only_slide` issue (no extra `missing_alt`/`missing_title`)
- `image_only_slide` issues carry `draft_alt_text`, `region_meta.ocr_text` and `region_meta.ocr_text_blocks` from a Vision OCR pass
- `formula_bitmap` issues carry `region_meta.merged_blocks` (fraction/limit pieces merged into one crop)

## Running Tests
```powershell
apps/worker/.venv/Scripts/python.exe -m pytest apps/worker/tests -v
```

## Docker
```powershell
docker build -t equadoc-worker apps/worker
docker run --rm -p 7860:7860 --env-file apps/worker/.env equadoc-worker   # http://localhost:7860/health
```
The image runs as a non-root user on `$PORT` (default 7860).

## Production deploy (Oracle Cloud VM)
The live worker runs on the team's Oracle Cloud VM (Ubuntu ARM64) at `https://equadoc-api.rkaaaa.my.id`.
Caddy terminates HTTPS and proxies to the `equadoc-worker` container on `127.0.0.1:8000`. The web app's
`FASTAPI_WORKER_URL` points at that URL.

On the VM, `/opt/equadoc` holds:
- `src/`: the deployed source, a `git archive` of `apps/worker`. `src.prev/` keeps the previous one for rollback.
- `REVISION`: the branch, commit and image tag that are live.
- `worker.env`: secrets (root, mode 600). Never copy it into the repo.
- `cache/`: the Vision cache, mounted at `/cache`.
- `DEPLOY.md`: the exact `docker run` flags.

Redeploy from a commit:
```bash
# local
git archive -o worker.tar HEAD:apps/worker
scp worker.tar ubuntu@<vm>:/tmp/
# on the VM
cd /opt/equadoc && sudo rm -rf src.prev && sudo mv src src.prev && sudo mkdir src && sudo tar -xf /tmp/worker.tar -C src
cd src && sudo docker build -q -t equadoc-worker:<tag> .
sudo docker rm -f equadoc-worker
sudo docker run -d --name equadoc-worker --restart unless-stopped --memory 4g --memory-swap 4g \
  -p 127.0.0.1:8000:8000 --env-file /opt/equadoc/worker.env -e PORT=8000 -e VISION_CACHE_DIR=/cache \
  -v /opt/equadoc/cache:/cache equadoc-worker:<tag> \
  sh -c "uvicorn main:app --host 0.0.0.0 --port 8000 --workers 2 --proxy-headers --forwarded-allow-ips=*"
# then update /opt/equadoc/REVISION and check https://equadoc-api.rkaaaa.my.id/health
```
To roll back, start the previous image tag with the same `docker run` flags (`sudo docker images equadoc-worker` lists them).

### Hugging Face Spaces (alternative)
For a Hugging Face Space (Docker SDK), upload the contents of `apps/worker` with `deploy/SPACE_README.md` as the
Space's `README.md`. Set `GEMINI_API_KEY` as a Space **secret** and `VISION_PROVIDER`, `VISION_MODEL`, `CORS_ORIGINS`
as variables. Never commit `.env`.

## Benchmarks
- `evidence/pilot-pdf-accuracy/`: PDF parser Before (`c5f8519`) vs After on a synthetic corpus with ground truth, plus aggregate numbers for one real deck (`RESULTS.md`). `run_real_corpus.py` stress-tests a folder of real lecture files and records totals only, no file names (`REAL_CORPUS.md`: 48 files, 0 crashes; on the Word-exported modules, 32/32 typed equation lines found and 30/30 formula crops are real math, with the limits listed there).
- `evidence/pilot-formula/`: OMML → LaTeX → Temml, first attempt vs after one retry.
