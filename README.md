# EqualDoc

> **Slides and PDFs, equal for every student.**
>
> EqualDoc turns inaccessible lecture slides and PDFs into HTML5 and MathML that blind and low-vision students can read.

[![STACK 2026 Finalist](https://img.shields.io/badge/STACK%202026-Top%2010%20Finalist-0B5D6B.svg)](https://instagram.com/gdgocitb)
[![Standard](https://img.shields.io/badge/WCAG-2.2%20Level%20AA-0A7A5B.svg)](https://www.w3.org/WAI/standards-guidelines/wcag/)
[![Format](https://img.shields.io/badge/Format-HTML5%20%2B%20MathML-16181A.svg)](https://www.w3.org/Math/)

---

## ConstructEd 2026

This repository is a fork of [Rkaaaa404/equadoc](https://github.com/Rkaaaa404/equadoc), prepared for [ConstructEd 2026](https://constructed-2026.devpost.com/). The same team originally built it as Equadoc for STACK 2026, where it was a Top 10 finalist. For ConstructEd it is renamed EqualDoc. Everything up to the [`pre-constructed-2026`](https://github.com/4-IT-Company/equaldoc/tree/pre-constructed-2026) tag existed before this entry.

**New for ConstructEd:**

- Renamed from Equadoc to EqualDoc, with new landing page, sign-in and page metadata copy.

---

## Overview

**EqualDoc** aims to make slide and PDF documents equal for every student. It enables course lecturers, teaching assistants (TAs), peer volunteers, and blind or low-vision students to collaboratively remediate inaccessible STEM lecture slides (`.pptx`) and PDF exports (`.pdf`) into semantic **HTML5**, native W3C **MathML**, and accessible HTML data tables (`<table class="equadoc-data-table">`).

Built for **STACK 2026** by Google Developer Groups on Campus (GDGoC) ITB under **Case 1: Smarter Campus and Learning** by team **`4 IT OTW Big Tech`**.

### Empirical Problem & Evidence
- **3,128 active university students with disabilities** across 282 Indonesian institutions, with **visual impairments ranking highest (1,727 entries)** (PDDikti Kemdiktisaintek, June 2026).
- Reproducible computational audit across **11 real engineering lecture decks (299 slides)** (`./evidence/audit/`): **216 of 248 images (87.1%)** lacked alt-text (`F-06`), **196 of 299 slides (65.6%)** lacked semantic title placeholders (`F-07`), and **831 `<m:oMath>` equations** were locked inside visual slides (`F-09`).
- Standard PowerPoint *Save As PDF* export across 82 math slides triggered **67 Sinhala `න` (`U+0DB1`) symbol corruptions** for integral glyphs and **839 linear `/Alt` strings** (up to 403 characters; **149** exceeding 100 chars) (`F-10`).

---

## Key Features & Architecture

1. **Dual-Input Structural & Diagnostic Ingestion (`.pptx` + `.pdf`):**
   - **Native `.pptx`:** Deterministic XML extraction (`python-pptx` + `lxml`) preserves headings, alt-text gaps, native tables, and `<m:oMath>` equation trees cleanly before PDF export corruption occurs.
   - **Legacy `.pdf`:** `PyMuPDF` inspection detects corrupted glyphs (`U+0DB1` Sinhala `න`, `U+FFFD`, Private Use Area glyphs), `image_only_slide` scans, and crops high-DPI regions for selective Multimodal Vision LLM drafting with **Corrupted / Needs Fix / Clean** diagnostic triage (`diagnostics.ts`).
2. **Deterministic MathML Validation & Indonesian Structure Aid (`P1-02`):**
   - Server-side **Temml** compilation (`POST /api/math/validate`) validates every LaTeX formula (max 1x `/worker/retry-formula` self-correction on failure).
   - **Formula Risk Highlighter & Indonesian Summary (`formula-risk.ts`):** Highlights high-risk LaTeX tokens (`-`, `^`, `_`, `\le`, `\frac`) with click-to-select editor focus alongside an Indonesian structural preview (*"Persamaan memuat integral tentu batas a sampai b..."*) to speed verification.
3. **Strict Side-by-Side Verification & Publish Gate (`ADR-004`):**
   - Reviewers compare original cropped slide regions against live MathML & spoken screen-reader previews (`Alt+Shift+A` / `E` / `N` / `P`). **No bulk approvals exist for math.**
   - **`POST /api/documents/publish`** re-checks PostgreSQL `issues` + `fixes` (plus Supabase Row Level Security) before publishing versioned HTML5 editions (`v1 -> v2 -> ...`).
4. **Semantic Chart Data Tables (`P1-01`) & Standalone HTML5 Export:**
   - **Chart Table Editor (`ChartTableEditorCard.tsx` + `POST /api/documents/extract-chart`):** Extracts or edits structured chart rows/columns into `<table class="equadoc-data-table">` with `<caption>` and `<th scope="col">`.
   - **Standalone Bundle Download (`GET /api/documents/export`):** Exports a self-contained WCAG 2.2 AA HTML5 + native MathML document (`X-Robots-Tag: noindex, nofollow`) ready for local browsers with NVDA 2025.1+ / MathCAT.
5. **RBAC, RLS Security & Privacy Compliance (`ADR-005`):**
   - Distinguishes `classroom_official` vs `private_accommodation` (`UU No. 28/2014 Art. 44` & `Marrakesh Treaty / Perpres No. 1/2020`).
   - Stores **zero student disability/medical status fields** (`UU PDP No. 27/2022`).
   - Enforces PostgreSQL RLS + `SECURITY DEFINER` helpers (`./supabase/migrations/20261212_000001_rls_and_publish_gate.sql`) and strictly blocks personal self-registered accounts from the demo role switcher (`HTTP 403`).

---

## Team: `4 IT OTW Big Tech`

| Member | Final Role | Primary Ownership |
|---|---|---|
| **Evan Christian Nainggolan** | Team Leader, Full-Stack Web, Security & Demo Lead | Next.js App Router, RBAC/Demo Guard, Supabase RLS & Publish Gate, `P1-01`/`P1-02` UI, Docker & Vercel setup |
| **Rayhan Agnan Kusuma** | Pitch Deck Designer & Disability Partner/Survey Lead | `16:9` Final Pitch Deck, partner outreach & disability user validation (`evidence/user-validation/`), live E2E QA |
| **Rayka Dharma Pranandita** | PDF Accuracy, Backend Parser & Worker Deploy Lead | Python FastAPI worker, OpenXML & PyMuPDF parser upgrades, `POST /worker/extract-chart`, free worker deployment |
| **Naufal Ardhana** | Validation QA, Accessibility Testing & Docs Lead | NVDA 2025.1+ / MathCAT verification, human remediation benchmarks, `axe-core` audit, documentation & EN proofread |

---

## Development Progress (`Semifinal c5f8519 -> Final`)

- **Plan 1 — Canonical RBAC & Demo Role Guard:** Extracted unified `src/lib/rbac.ts`, enforced server `HTTP 403` across workspace mutations/upload/publish, restricted 1-Click Role Switcher strictly to demo sessions, and removed legacy `.skill/anti-slop.md`.
- **Plan 2 — Supabase RLS, Private Storage Scoping & Authoritative Publish Gate:** Authored idempotent PostgreSQL + Storage RLS migration (`supabase/migrations/20261212_000001_rls_and_publish_gate.sql`), migrated user queries/Signed URLs to `createSupabaseServerClient()`, isolated `notFound()` private UUID SSR pages, and added DB re-verification + `v1 -> v2` versioning on publish.
- **Plan 3 — SSOT `P1-01`, `P1-02` & PDF Diagnostic Triage:** Implemented `formula-risk.ts` (`P1-02`), `diagnostics.ts` (`Corrupted` / `Needs Fix` / `Clean / Verified`), `semantic-html.ts` + `ChartTableEditorCard.tsx` + `POST /api/documents/extract-chart` (`P1-01` with graceful `manual_template` fallback), `<figure class="equadoc-math-block">`, High Contrast legibility, and `X-Robots-Tag: noindex, nofollow`.
- **Plan 4 — Production Hardening, HTML5 Export, Docker Offline Stack & WCAG Audit:** Added `GET /api/documents/export` + `Export HTML5` UI actions, `GET /api/health`, `maxDuration = 60` + `AbortController` timeouts, bundled `apps/web/samples/` binaries for Vercel Root Directory builds, added zero-conflict `docker-compose.yml` offline stage stack, and ran automated `axe-core` WCAG 2.2 AA auditing (`./evidence/a11y-audit/`).
- **Plan 5 — Full-Flow Bugfix & Supabase E2E Hardening:** Fixed course-creation/reset server validation, Postgres RLS `.insert()` creator enrollment, publish-gate mutation flush ordering, member 404 dialog retention, and `"student"` default auth parity.
- **Plan 6 — PDF Accuracy Worker Integration & Full-Slide Semantic Reader:** Merged `feat/pdf-accuracy` (`pdf_parser.py` block merging & false-positive reduction, `pymupdf-layout` table recovery, `draft_page_ocr` for scanned pages, live `/worker/extract-chart`, and `evidence/pilot-pdf-accuracy/` benchmarks) and unified `/read` + `GET /api/documents/export` via `slide-reader.ts` to render full slides in original reading order.

### Verified PDF & Formula Benchmarks
- **Formula Temml Pipeline (`./evidence/pilot-formula/`):** **55/55 (100%)** synthetic STEM expressions passed deterministic Temml compilation on 1st attempt (`0` retries needed).
- **PDF Accuracy Upgrade (`./evidence/pilot-pdf-accuracy/RESULTS.md`):**
  - **Synthetic Corpus (3 decks, 27 pages):** Formula recall improved `6/15 (40%) -> 15/15 (100%)`, precision `6/50 (12%) -> 15/15 (100%)`, false-positive prose formulas dropped `29/33 (88%) -> 0/33 (0%)`, and tables recovered rose `0/3 -> 3/3 (100%)`.
  - **Real Smart-City Deck (33 OCR'd slides):** Review issues dropped `63 -> 16`, false `formula_bitmap` issues dropped `30 -> 0`, and semantic tables recovered rose `0 -> 12` (`REAL_CORPUS.md` additionally stress-tested 48 real lecture files with `0` crashes).

---

## Quick Start & Setup

### Demo Accounts (For Judges & Evaluators)
Open `/login` and click any of the **4 1-Click Demo Login** cards, or switch personas via the topbar demo switcher inside the workspace:
- **Course Lecturer:** `naufal.lecturer@itb.ac.id`
- **Teaching Assistant (TA):** `evan.ta@itb.ac.id`
- **Peer Volunteer:** `rayhan.uld@itb.ac.id`
- **Student Reader:** `rayka.student@itb.ac.id`

*(Note: Personal accounts created via normal sign-up are isolated with a static role badge and blocked from switching into demo personas via `HTTP 403`.)*

### Option A: 1-Command Offline Stage Stack (Docker — Zero Internet Required)

```bash
docker compose up --build -d
```

- Web UI (`offline_json` persistence + `.data/equadoc-db.json` volume): `http://localhost:3000`
- FastAPI Worker (`VISION_PROVIDER=mock` offline default): `http://localhost:8000`
- Health Check: `http://localhost:3000/api/health` and `http://localhost:8000/health`

See [./docker/README-OFFLINE.md](./docker/README-OFFLINE.md) for offline verification commands.

### Option B: Local Development (Next.js + FastAPI + Supabase)

1. **Database (Supabase Free Tier):** Execute [./supabase/migrations/20261212_000001_rls_and_publish_gate.sql](./supabase/migrations/20261212_000001_rls_and_publish_gate.sql) once in **Supabase Dashboard -> SQL Editor**, and ensure private Storage bucket `equadoc-slides` exists.
2. **Python Worker (`apps/worker`):**
   ```bash
   cd apps/worker
   python -m venv .venv
   # Windows: .\.venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   cp .env.example .env
   uvicorn main:app --reload --host 127.0.0.1 --port 8000
   ```
3. **Next.js Frontend & Node Temml Layer (`apps/web`):**
   ```bash
   cd apps/web
   npm ci
   cp .env.example .env
   npm run dev
   ```
   Open `http://localhost:3000` (or try the no-login showcase directly at `/courses/calc-2/read/bab-4-integral`).

### Verification & Accessibility Audit Commands

```bash
cd apps/web
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint check
npm run build        # Next.js production standalone build
npm run audit:a11y   # Automated Chrome/Edge CDP axe-core audit -> ../../evidence/a11y-audit/
```

---

## Core API Endpoints

| Endpoint | Purpose |
| :--- | :--- |
| `POST /api/documents/inspect` | Auth/RBAC check $\to$ forwards `.pptx`/`.pdf` to `/worker/inspect`, validates formulas via Temml (+ 1x retry), persists to Supabase or JSON fallback |
| `POST /api/math/validate` | Server-side deterministic Temml LaTeX-to-MathML compilation + optional worker retry |
| `POST /api/documents/extract-chart` | Auth/RBAC + SSRF guard $\to$ proxies `/worker/extract-chart` (`live_worker` or `manual_template` fallback) |
| `POST /api/documents/publish` | Authoritative server DB re-verification of all equations + MathML $\to$ publishes `accessible-v{N}.html` |
| `GET /api/documents/export` | Streams standalone WCAG 2.2 AA HTML5 + MathML file download (`noindex, nofollow`) |
| `POST /api/workspace` | Role-gated workspace mutations (courses, invite join, issue review, member access, student flags) |
| `GET /api/health` | Non-secret operational readiness check (`web`, `worker`, `supabase` status) |

---

## Repository Structure

```text
equadoc/
├── apps/
│   ├── web/                    # Next.js App Router frontend, Temml APIs & standalone exporter
│   └── worker/                 # Python FastAPI OpenXML, PyMuPDF & Vision LLM microservice
├── docker/                     # worker.Dockerfile, web.Dockerfile & offline stage docs
├── docs/
│   └── ssot/                   # Single Source of Truth specs (Equadoc.md, FLOW.md, FINAL_READINESS.md, JOBDESK_FINAL.md)
├── evidence/
│   ├── audit/                  # Reproducible slide & PDF corruption audit CSVs/scripts
│   ├── a11y-audit/             # Automated axe-core WCAG 2.2 AA reports
│   ├── pilot-formula/          # 50+ synthetic & OMML formula benchmark suite
│   └── pilot-pdf-accuracy/     # Before/after PDF accuracy & real-corpus benchmarks
├── supabase/migrations/        # Idempotent PostgreSQL & Storage RLS + Publish Gate SQL
└── docker-compose.yml          # Offline Bandung venue fallback stack
```

---

## Honest Known Limitations & AI Disclosure

### Known Limitations
- **Complex Chart / Diagram Extraction:** `POST /worker/extract-chart` uses Multimodal Vision LLM extraction paired with deterministic table validation (`needs_manual_edit` flags estimated `~` values or incomplete cells); when offline or rate-limited, `/api/documents/extract-chart` falls back gracefully to `manual_template` so reviewers can verify/enter exact rows manually.
- **Vision API Rate Limits & Offline Mode:** Legacy scanned PDFs depend on external Vision LLM credentials when online; in air-gapped Docker offline mode, Vision falls back cleanly to `VISION_PROVIDER=mock` placeholder drafts alongside deterministic OpenXML & Temml parsing.
- **Browser Preview vs Desktop Assistive Technology:** In-browser readout previews approximate spoken phrasing deterministically; official accessibility validation for blind learners uses standalone HTML5 + MathML opened in desktop browsers paired with **NVDA 2025.1+ and MathCAT**.
- **Cloud Serverless Payload Cap:** Vercel Hobby caps request bodies at ~4.5 MB, whereas local/Docker runs support lecture files up to 50 MB.

### Material AI Assistance Disclosure
- **Runtime (Optional Selective Drafting):** Multimodal Vision LLM API drafts descriptions for image regions missing alt-text and LaTeX drafts for PDF bitmap equation crops. Every generated draft is checked deterministically by **Temml** and requires explicit per-item human approval before publication (`No Bulk Approve`).
- **Development:** AI coding assistants (Antigravity IDE) were used for documentation cross-referencing, UI/test scaffolding, and code audits; all architecture decisions, security policies, benchmarks, and human validation remain verified by team `4 IT OTW Big Tech`.

---

## Essential Documentation

- [Single Source of Truth (`Equadoc.md`)](./docs/ssot/Equadoc.md)
- [Routes, API Contracts & User Flows (`FLOW.md`)](./docs/ssot/FLOW.md)
- [Final Production Readiness (`FINAL_READINESS.md`)](./docs/ssot/FINAL_READINESS.md)
- [Final Jobdesk & Slide Ownership (`JOBDESK_FINAL.md`)](./docs/ssot/JOBDESK_FINAL.md)

## Legal & Privacy Compliance
- **Indonesian Copyright Law (UU No. 28/2014 Art. 44) & Marrakesh Treaty (Perpres No. 1/2020):** Non-commercial accessible-format adaptation restricted to authorized classroom and private accommodation rooms (`noindex, nofollow`).
- **Indonesian Personal Data Protection Law (UU PDP No. 27/2022):** Zero student medical records or disability diagnosis flags are stored.
