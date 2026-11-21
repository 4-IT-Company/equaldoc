# Equadoc Worker Service (FastAPI)

> **Lead Engineer:** Rayka Dharma Pranandita (Document Parser & Vision Pipeline Engineer)

## Overview
Stateless FastAPI microservice handling document parsing and selective Vision LLM drafting:
1. **OpenXML Parsing (`.pptx`):** Canonical slide order, `<mc:Choice>`-only traversal, `<p:grpSp>` recursion, missing title candidate detection (`WCAG 2.4.6`), missing/low-quality alt-text detection (`WCAG 1.1.1`), SHA-256 deduplication + decorative heuristics, `<a:tbl>` extraction, `<c:chart>` flagging, and deterministic `<m:oMath>` → Temml-compatible LaTeX conversion.
2. **PDF Parsing (`.pdf`):** `PyMuPDF` text/font analysis, PowerPoint PDF corruption detection (`U+0DB1` `න` & PUA glyphs), high-DPI (`216 DPI`) formula region cropping, image extraction, and scanned page flagging.
3. **Selective Vision LLM (`gemini-2.5-flash`):** Pay-only-for-gaps enrichment with persistent SHA-256 disk caching (`.cache/vision_cache.json`) and automatic offline `mock` fallback when `GEMINI_API_KEY` is unset.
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
  "vision_model": "gemini-2.5-flash"
}
```

### 2. `POST /worker/inspect` (`multipart/form-data`)
Form fields: `document_id` (string), `file_type` (`"pptx"` | `"pdf"`), `file` (binary).

Returns `InspectionResult`:
- `slides[]`: Ordered semantic slide AST (`heading`, `paragraph` with `{{math:element_id}}` inline tokens, `math_block`, `image`, `table`, `chart`) so `/api/documents/[docId]/publish` can assemble HTML5 + MathML directly without re-parsing the original file.
- `issues[]`: Review queue items matching `Equadoc.md` §10 (`element_id`, `page_number`, `issue_type`, `wcag_ref`, `extraction_origin`, `region_meta` including `is_inline`/`complexity`/`paragraph_id`, `crop_image_base64` data URI, `draft_latex`, `draft_alt_text`, `draft_heading`, `suggested_decorative`, `needs_manual_edit`).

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

## Running Tests
```powershell
apps/worker/.venv/Scripts/python.exe -m pytest apps/worker/tests -v
```
