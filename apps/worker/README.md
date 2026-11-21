# Equadoc Worker Service (FastAPI)

> **Lead Engineer:** Rayka Dharma Pranandita (Document Parser & Vision Pipeline Engineer)

## Overview
This service handles backend compute-heavy document processing:
1. **OpenXML Parsing (`.pptx`):** Inspecting slide hierarchies, detecting missing titles, detecting images without alt-text, and extracting native `<m:oMath>` equations into LaTeX before export corruption occurs.
2. **PDF Parsing (`.pdf`):** Utilizing `PyMuPDF` to inspect text layers, flag font/glyph substitution issues, and extract bitmap regions.
3. **Multimodal Vision Integration:** Drafting technical descriptions and LaTeX expressions for missing alt-text and bitmap formulas.
4. **Chart-to-Table Extractor (`P1-01`):** Final Day live build feature for extracting static charts into semantic data tables.

## Quick Start (Local Setup)

```powershell
# Navigate to worker directory
cd apps/worker

# Create virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Run server with live reload
uvicorn main:app --reload --port 8000
```

## API Documentation
Once running, interactive OpenAPI documentation is available at:
`http://localhost:8000/docs`
