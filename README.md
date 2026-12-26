# EqualDoc

**Slides and PDFs, equal for every student.**

[Live site](https://equaldoc.vercel.app) · [Sample lesson, no login](https://equaldoc.vercel.app/courses/calc-2/read/bab-4-integral) · [Demo accounts](https://equaldoc.vercel.app/login)

Picture a blind student opening this week's calculus slides. Classmates see an integral with its limits, its area and its reasoning. Their screen reader says "image", or reads out a broken character. They can ask a friend for the answer, but they cannot explore how it was reached.

EqualDoc turns PowerPoint and PDF lectures into web pages with headings, described figures and real MathML equations, which screen readers can explore piece by piece. **A person checks every equation before students see it.**

## The problem

- **In Indonesia:** 3,128 students with disabilities study at 282 campuses. Visual disability is the largest recorded group, at 1,727 (June 2025 data).
- **Worldwide:** at least 2.2 billion people have a near or distance vision impairment (WHO).
- **In our own lectures:** we audited 22 real PowerPoint decks (834 slides) from our courses.

| Found in the audit | Count |
| --- | ---: |
| Images with no alt text | 400 of 457 (87.5%) |
| Slides with no title to navigate by | 237 of 834 (28.4%) |
| Decks with at least one undescribed image | 20 of 22 |

The decks are private, so [the script](./evidence/audit/audit_pptx.py) saves totals only. External figures are listed in [sources](./evidence/sources.md).

## How it works

1. **Upload** a `.pptx` or `.pdf`. PowerPoint equations are read directly from the file. AI drafts only what is missing, such as image descriptions and equations trapped in pictures. The deck opens once its slides are read, and descriptions keep arriving in the background. Slide bullets and numbering become real lists.
2. **Review** each item beside the original. Symbols that are easy to misread are highlighted. There is no "approve all" for equations.
3. **Publish.** The database itself refuses to publish while any equation is unchecked.
4. **Read** in the browser, or download one HTML file that works offline.
5. **Follow the reasoning.** Step through a solution one line at a time, with a plain reason for each. A reviewer approves the steps first.
6. **Report.** A student can send any element back to the reviewers, and the fix ships as a new version.

## How it compares

| | Equations in PowerPoint | A person must approve each equation | Students can send one element back |
| --- | --- | --- | --- |
| **EqualDoc** | Converted to MathML | Yes, enforced by the database | Yes |
| **Anthology Ally** | Docs describe Word equations only | Not described | Not described |
| **Mathpix** | Accepts PowerPoint, returns MathML | No built-in verification step | Not described |

Based on their public pages in December 2026; see [sources](./evidence/sources.md).

## What we have measured

| Test | Result |
| --- | --- |
| [Equation conversion](./evidence/pilot-formula/), 55 synthetic equations | 55 compiled to valid MathML on the first try |
| [PDF parser](./evidence/pilot-pdf-accuracy/RESULTS.md), 27 synthetic pages | Equations found: 6 of 15 before our changes, 15 of 15 after |
| [Real course files](./evidence/pilot-pdf-accuracy/REAL_CORPUS.md), 48 files | 0 crashes |
| [Automated accessibility check](./evidence/a11y-audit/AXE_AUDIT_REPORT.md), 9 screens | 0 WCAG 2.2 AA violations found by axe-core |
| [Scripted NVDA and MathCAT test](./evidence/nvda/FINDINGS.md) | Equations read as mathematics; faults found and fixed |
| Field session with a blind community | A fully blind member read the actual formula with NVDA (earlier version) |

**Not measured yet:** how many planted mistakes reviewers catch ([test kit](./evidence/seeded-errors/)), and a controlled study with blind students. Valid MathML is not proof that an equation is *right*, which is why a person checks each one.

## Known limits

- Our audit covers one campus, and template images not marked decorative count as missing alt text.
- Scanned PDFs and complex charts depend on AI drafts and need more reviewer work.
- The readout shown on screen is an approximation. Real speech comes from the student's own screen reader.

## ConstructEd 2026

EqualDoc began as [Equadoc](https://github.com/Rkaaaa404/equadoc), built by the same team for STACK 2026, where it was a Top 10 finalist. Everything up to the [`pre-constructed-2026`](https://github.com/4-IT-Company/equaldoc/tree/pre-constructed-2026) tag existed before this entry.

**New for ConstructEd:**

- A new audit of 22 decks with a script anyone can run on their own slides.
- Plain-English equation summaries and review guidance, previously in Indonesian.
- A fully reviewed public sample lesson with accurate counts and a corrected integral.
- The review screen now keeps each PowerPoint equation as first read from the file, so a wrong draft can be seen beside it.
- A test kit that plants mistakes to measure how well reviewers catch them.
- A complete database setup, so the project can be deployed from scratch.
- The EqualDoc name and new landing page copy.

- Equation Walkthrough, and fixes from a scripted NVDA test.

## Quick Start & Setup

### Demo Accounts
Open `/login` and click any of the **4 1-Click Demo Login** cards, or switch personas via the topbar demo switcher inside the workspace:
- **Course Lecturer:** `naufal.lecturer@equaldoc.example`
- **Teaching Assistant (TA):** `evan.ta@equaldoc.example`
- **Peer Volunteer:** `rayhan.uld@equaldoc.example`
- **Student Reader:** `rayka.student@equaldoc.example`

*(Note: Personal accounts created via normal sign-up are isolated with a static role badge and blocked from switching into demo personas via `HTTP 403`.)*

### Option A: Offline Stack (Docker)

```bash
docker compose up --build -d
```

- Web UI (`offline_json` persistence + `.data/equadoc-db.json` volume): `http://localhost:3000`
- FastAPI Worker (`VISION_PROVIDER=mock` offline default): `http://localhost:8000`
- Health Check: `http://localhost:3000/api/health` and `http://localhost:8000/health`

See [./docker/README-OFFLINE.md](./docker/README-OFFLINE.md) for offline verification commands.

### Option B: Local Development (Next.js + FastAPI + Supabase)

1. **Database (Supabase Free Tier):** Run the files in [./supabase/migrations](./supabase/migrations) in filename order in **Supabase Dashboard -> SQL Editor**. The first creates the tables and the private `equadoc-slides` Storage bucket; the second adds the access rules and publish gate.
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

### Checks

```bash
cd apps/web
npm run typecheck && npm run lint && npm run build
npm run audit:a11y   # needs the app running
```

## Built with

Next.js, Temml, Supabase (Postgres, Auth, Storage), a Python FastAPI worker with PyMuPDF and python-pptx, and Gemini for drafts.

```text
apps/web        Next.js app, equation checks and HTML export
apps/worker     PowerPoint and PDF parsing, AI drafts
supabase        Tables, access rules and the publish gate
evidence        Audits, benchmarks and sources
docs            Project spec, user flows and NVDA testing guide
```

**AI use:** in the product, AI writes drafts that a person must approve. During development, we used AI coding assistants for code, tests and documentation.

**Privacy:** EqualDoc never asks for or stores a student's disability status. Course files stay in private storage, visible only to course members.

## Team: 4 IT OTW Big Tech

| Member | Focus |
| --- | --- |
| Evan Christian Nainggolan | Team lead, web app and security |
| Rayhan Agnan Kusuma | Design and disability outreach |
| Rayka Dharma Pranandita | Parsing, backend and deployment |
| Naufal Ardhana | Testing, accessibility and documentation |

More detail: [project spec](./docs/ssot/EqualDoc.md) and [user flows](./docs/ssot/FLOW.md), both in Indonesian.
