# Equadoc

> **Collaborative STEM Learning Content Remediation into Accessible HTML5 & MathML for Visually Impaired University Students**

[![STACK 2026 Semifinalist](https://img.shields.io/badge/STACK%202026-Semifinalist-blue.svg)](https://instagram.com/gdgocitb)
[![Standard](https://img.shields.io/badge/WCAG-2.2%20Level%20AA-success.svg)](https://www.w3.org/WAI/standards-guidelines/wcag/)
[![Format](https://img.shields.io/badge/Format-HTML5%20%2B%20MathML-orange.svg)](https://www.w3.org/Math/)

---

## 🌊 Overview

**Equadoc** (*Equal & Accessible STEM Documents*) is an accessibility remediation platform that enables course instructors, teaching assistants, peer volunteers, and blind/low-vision students to collaboratively transform inaccessible lecture slides (`.pptx`) and portable documents (`.pdf`) into navigable **HTML5** and native **MathML**.

Built for **STACK 2026** by Google Developer Groups on Campus (GDGoC) Institut Teknologi Bandung (ITB) under **Case 1: Smarter Campus and Learning**.

### The Core Problem
- **3,128 active university students with disabilities** across 282 Indonesian higher education institutions, with **visual impairments ranking highest (1,727 recorded entries)** (PDDikti Kemdiktisaintek, June 2026).
- Standard lecture materials in STEM fields are heavily visual: PowerPoint presentations lack semantic headings and alternative text for 87.1% of images (`F-06`).
- Exporting slide decks with formulas to PDF causes catastrophic text-layer corruption (e.g., integral $\int$ glyphs mangled into Sinhala `න` characters, unnavigable linear `/Alt` texts up to 400+ characters) (`F-10`).
- Traditional PDF remediation requires prohibitive manual effort (Adobe Acrobat tagging failure rate > 60% for non-experts, CHI '25).

### The Equadoc Solution
1. **Dual-Input Pipeline:**
   - Native `.pptx`: Extracts slide hierarchy, text, and OpenXML `<m:oMath>` equations deterministically *before* PDF export corruption can occur.
   - Legacy `.pdf`: PyMuPDF visual inspection with multimodal vision drafting for missing alt-texts and bitmap equation crops.
2. **Deterministic Mathematical Guardrail:**
   - Every LaTeX equation draft is validated via a server-side **Temml** compilation engine with automated 1x self-correction retries.
3. **Strict Side-by-Side Verification:**
   - Teaching assistants inspect original visual crops alongside live MathML renderings. No bulk automated approvals for formulas.
4. **Interactive NVDA MathCAT Reader:**
   - Outputs semantic HTML5 and native `<math>` elements with LaTeX source annotations, fully navigable by term/numerator/denominator in Indonesian and English via NVDA 2025.1+ and mobile screen readers.
5. **Student-Driven Feedback Loop:**
   - Blind students can directly flag confusing alt-text descriptions or formulas with a single keystroke, routing feedback straight into the TA review queue.

---

## 👥 Team: 4 IT OTW Big Tech

| Member | Technical Role | Focus & Responsibilities |
|---|---|---|
| **Evan Christian Nainggolan** | Team Leader & Product Lead | Accessibility research, Semifinal video production, proposal co-lead, pitch presentation |
| **Rayhan Agnan Kusuma** | Full-Stack & Assistive UI Engineer | Next.js 15 App Router, Radix UI, Supabase Auth/DB/RLS, Temml validation, `/review` & `/read` UI |
| **Rayka Dharma Pranandita** | Document Parser & Vision Pipeline Engineer | FastAPI worker, OpenXML `<m:oMath>` extraction, PyMuPDF inspection, Vision LLM client |
| **Naufal Ardhana** | MathML QA, Testing & Data Engineer | NVDA + MathCAT screen reader verification, proposal benchmarks, formula test dataset |

---

## 📁 Repository Structure

```text
├── apps/
│   ├── web/                    # Next.js App Router frontend & Temml Node validator
│   └── worker/                 # Python FastAPI document parsing & Vision LLM worker
├── deliverables/
│   ├── proposal/               # Semifinal 10-page proposal drafts & figures (Deadline: Nov 30)
│   └── video/                  # 2-minute explanatory video script, assets & recordings
├── docs/
│   ├── ssot/
│   │   ├── Equadoc.md          # Locked Single Source of Truth (SSOT v1.0)
│   │   ├── FLOW.md             # Website routes, API contracts & user flows
│   │   └── JOBDESK.md          # Team roles, MVP scope & Semifinal sprint timeline
│   ├── competition/
│   │   └── stack_2026_master_handbook_ai_ideation_context.md
│   └── legacy/                 # Archived initial ideation concepts (Akses, Tenggat)
└── evidence/
    ├── audit/                  # Reproducible scripts & CSVs for slide accessibility audit
    └── pilot-formula/          # Formula validation test scripts (N >= 50 benchmark)
```

---

## 🗺️ Key Milestones & Semifinal Sprint

- **Nov 20, 2026:** Repository setup, architecture contracts, and workspace scaffolding.
- **Nov 21–22, 2026:** Core parsers (`.pptx` / `.pdf`), Vision LLM drafting, Temml validation, and `/review` + `/read` interfaces.
- **Nov 23, 2026 (Hard Milestone):** **MVP Freeze** — End-to-end flow operational (Upload $\to$ Inspect $\to$ Validate $\to$ Review $\to$ Read).
- **Nov 24–27, 2026:** Formula benchmark testing, proposal layout, video recording (NVDA screen reader demo).
- **Nov 30, 2026 (23:59 WIB):** **Semifinal Submission** (10-page Proposal PDF + 2-minute Video).
- **Dec 7, 2026:** Top 10 Finalist Announcement.
- **Dec 16, 2026:** Final Day in Bandung (Live Build Session + 10-min Pitch & Demo).

---

## 📖 Essential Documentation Links

- [Single Source of Truth (Equadoc.md)](file:///docs/ssot/Equadoc.md)
- [Website Routes & User Flows (FLOW.md)](file:///docs/ssot/FLOW.md)
- [Sprint Schedule & Jobdesk (JOBDESK.md)](file:///docs/ssot/JOBDESK.md)
- [STACK 2026 Handbook Context](file:///docs/competition/stack_2026_master_handbook_ai_ideation_context.md)

---

## ⚖️ Legal & Privacy Compliance

- **Indonesian Copyright Law (UU No. 28/2014 Art. 44) & Marrakesh Treaty (Perpres No. 1/2020):** Permits non-commercial adaptation of published courseware into accessible formats for persons with print disabilities.
- **Indonesian Personal Data Protection Law (UU PDP No. 27/2022):** Equadoc does not store student medical records or disability classification data.
