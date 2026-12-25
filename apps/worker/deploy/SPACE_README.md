---
title: EqualDoc Worker
emoji: 📄
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
short_description: Accessibility inspection API for slide decks and PDFs
---

# EqualDoc Worker

FastAPI service behind EqualDoc. It inspects `.pptx` and `.pdf` files for
accessibility gaps (missing titles, missing alt text, formulas as images, corrupted math text,
charts without data tables) and drafts fixes with Gemini Vision.

- `GET /health`: service status and active vision provider
- `POST /worker/inspect`: multipart `file` (+ `document_id`): issues, slides, diagnostics
- `POST /worker/extract-chart`: multipart `chart_image` (+ `document_id`, `slide_index`): chart → data table
- `POST /worker/retry-formula`: one LaTeX self-correction after a Temml error

Space secrets/variables: `GEMINI_API_KEY` (secret), `WORKER_API_TOKEN` (secret, the same value
as the web app's `WORKER_API_TOKEN`), `VISION_PROVIDER=gemini`, `VISION_MODEL`, `CORS_ORIGINS`
(the web app origin). Every `/worker/*` route needs `Authorization: Bearer <WORKER_API_TOKEN>`. Without a key the service runs in `mock` mode.
