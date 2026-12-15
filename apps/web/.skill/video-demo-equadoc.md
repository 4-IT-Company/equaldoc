---
name: equadoc-video-demo
description: >-
  Choreography, scene plan, and recording skill for filming Equadoc's 1080p60 web demo
  videos and 2x retina stills using nilbuild/video-demo, strictly mapped to FLOW.md
  (MVP Semifinal, Pre-Final, and Final Day boundaries) and STACK 2026 Video Assessment
  Rubric. Use when planning, scripting, filming, re-framing, or auditing Equadoc demo scenes.
globs:
  - "apps/web/src/**/*.tsx"
  - "docs/ssot/FLOW.md"
metadata:
  author: "Team 4 IT OTW Big Tech (Equadoc)"
  version: "1.0"
  engine: "https://github.com/nilbuild/video-demo"
  reference: "docs/ssot/FLOW.md"
  target: "STACK 2026 by GDGoC ITB — Semifinal 2-Minute Video & Final Day Pitch"
---

# Equadoc Web Video Demo Recording Skill (`FLOW.md` × `nilbuild/video-demo`)

<objective>
Film crisp, cursor-driven **1080p60 MP4** product walkthroughs and **2x retina PNG stills** of Equadoc (`apps/web`) directly from a pinned production build. Every scene strictly follows **`docs/ssot/FLOW.md`** so the recorded demo maximizes the STACK 2026 Video Rubric (**30% User Flow / Prototype Showcase** + **20% Progress Honesty & Next Steps**) while never misrepresenting planned Final Day features as already finished.
</objective>

---

## 1. Non-Negotiable Recording Rules (from `nilbuild/video-demo`)

1. **Pinned Production Build Only — Never Dev Server:**
   Film against `next build` + `next start` on an isolated port owned by the studio. Never film `next dev` (no HMR flashes, no Turbopack badge, no cold compile lag).
2. **Output Spec:**
   - **Video:** `1920×1080` at **60 fps** (`libx264` MP4) written to `demo-out/`.
   - **Stills:** **2x Retina PNG** at every key payoff moment (useful for the 10-page Semifinal Proposal PDF figures too!).
3. **Gesture First, Narrate on the Result:**
   Click/type/approve first $\to$ settle animation $\to$ push camera in (`actor.spotlight`) $\to$ hold over the result. Never narrate before the element is visible.
4. **Zoom Scale by Subject (Never Fixed):**
   | Subject | Scale | Example in Equadoc |
   |---|---|---|
   | Full layout / side-by-side comparison | **1.0 (no zoom)** | Original slide crop (left) vs LaTeX + MathML preview (right) |
   | Panel / card | **1.35 – 1.5** | Issue sidebar filter, Upload attestation card, Reader toolbar |
   | Single row / formula block | **1.7** | Specific `formula_omml` card, `<math>` integral equation |
   | Single control / badge | **1.9 – 2.2** | `Temml Valid` badge, `Publish HTML5` lock/unlock, `Copy LaTeX`, `Alt+Shift+A` |
5. **One Scene First, Read Every PNG, Then Stop & Ask:**
   Always film **1 pilot scene** (recommended: **Scene 3 — Review Editor**), inspect every generated PNG still with eyes to verify framing/zoom/no-clipped-popovers, and get user sign-off before batch-filming the remaining scenes.
6. **Voice Strategy (`DEMO_VOICE=0` vs Local Kokoro):**
   - **Recommended for STACK 2026 Video (`DEMO_VOICE=0`):** Film clean silent 1080p60 clips so the team can layer human English voice-over + **real NVDA + MathCAT screen-reader audio** in post-editing.
   - **If using Local Kokoro TTS (`af_heart`):** Spoken conversational English (contractions, "you/I", zero marketing adjectives like *powerful/seamless/effortless*, one idea per line) + mandatory `SAID_AS` pronunciation overrides:
     ```ts
     const SAID_AS: [RegExp, string][] = [
       [/\bEquadoc\b/g, "eh-kwah-dok"],
       [/\bLaTeX\b/g, "lay-tek"],
       [/\bMathML\b/g, "math M L"],
       [/\bTemml\b/g, "tem-ul"],
       [/\bOMML\b/g, "O M M L"],
       [/\bNVDA\b/g, "N V D A"],
       [/\bMathCAT\b/g, "math cat"],
       [/\bWCAG\b/g, "W C A G"],
     ];
     ```

---

## 2. Master Shot List — Exact Sync with `Storyboard Equadoc.xlsx` (41s Screen Recording + 3s Mobile Cut)

**Hard Limit (Handbook STACK 2026):** Total video $\le$ **2 minutes (120s)**, min **1080p**, clear English narration/subtitles.
`Storyboard Equadoc.xlsx` totals **115 seconds** (safe 5s margin), with **exactly 41 seconds** allocated to live Equadoc web screen recordings (Scene 3 Shots 3.1–3.4) plus a **3-second mobile responsive cut** (Scene 4 Shot 4.2). **Do NOT waste time filming `/login` or `/members` in the main 2-minute cut.**

| Shot ID | Target Duration | Route | Exact Choreography (`nilbuild/video-demo`) | Retina Stills (`shot`) |
|---|---:|---|---|---|
| **Shot 3.1** (`01-upload-inspect.scene.ts`) | **`7s`** | `/courses/calc-2` $\to$ Upload Modal $\to$ `/review` | Open `/courses/calc-2` (already signed in as TA) $\to$ open Upload modal, select synthetic `.pptx` + `source_rights_attestation` $\to$ status `reviewing` $\to$ click **Review** to reveal issue sidebar. | `shot-3-1-upload.png` |
| **Shot 3.2** (`02-review-temml.scene.ts`) | **`10s`** | `/courses/calc-2/documents/bab-4-integral/review` | Wide `1.0x` Side-by-Side (original crop left, LaTeX editor + live MathML right) $\to$ glide spotlight `1.7x` on original crop $\to$ spotlight `2.0x` on green **`Temml Valid`** badge & live `<math>` preview (show 1 `Needs Manual Edit` item in sidebar if present). | `shot-3-2-side-by-side.png`, `shot-3-2-temml-valid.png` |
| **Shot 3.3** (`03-review-gate-publish.scene.ts` — **PILOT FIRST!**) | **`12s`** | `/courses/calc-2/documents/bab-4-integral/review` | Zoom `1.9x` onto locked **`Publish HTML5`** button $\to$ edit 1 LaTeX symbol $\to$ press **`Alt+Shift+A`** (`actor.press` key-hint overlay!) to individually approve (no bulk-approve for math!) $\to$ status hits **100% Verified** $\to$ **`Publish HTML5`** unlocks $\to$ click **`Publish HTML5`**. | `shot-3-3-hotkey-approve.png`, `shot-3-3-publish-unlock.png` |
| **Shot 3.4** (`04-accessible-reader.scene.ts`) | **`12s`** | `/courses/calc-2/read/bab-4-integral` | Wide `1.0x` clean HTML5 + MathML reader $\to$ Tab focus ring moves from `<h2>` heading to native **`<math>`** integral block (`1.7x`, **hold 4s clean for real NVDA + MathCAT audio!**) $\to$ click **`Copy LaTeX`** (`2.0x`) $\to$ show `Copied!` toast. | `shot-3-4-reader-mathml.png`, `shot-3-4-copy-latex.png` |
| **Shot 4.2** (`05-mobile-curbcut.scene.ts`, *Optional*) | **`3–4s`** | `/courses/calc-2/read/bab-4-integral` (`390×844`) | Smooth vertical scroll on mobile viewport (`390×844`) showing responsive HTML5 + MathML readability (Curb-Cut Effect for all students). | `shot-4-2-mobile-reader.png` |

**Total Recorded Demo Footage:** **`41s`** (4 core shots) + `~3s` mobile B-roll = **`44s`** (exact fit for the 115s storyboard!).

---

## 3. Strictly DO NOT Film / Honesty Guardrail (Synced to Live Code + Handbook Rubric)

Per **Handbook STACK 2026 Video Rubric (`Progress Honesty & Next Steps — 20%`)**:
- **Already Built & Verified in Live Code (Show / State as COMPLETED):**
  - Full remediation loop: Upload (`.pptx`/`.pdf`) $\to$ OpenXML/Vision draft $\to$ Temml deterministic MathML validation (`298/298 = 100%` pass in `benchmark_results.json`) $\to$ Side-by-Side Review (`Alt+Shift+A`, no bulk approve) $\to$ Accessible HTML5 + MathML Reader + Student Flagging.
- **Reserved for Final Day Build Session (16 Dec 2026 — State as NEXT STEPS, Do NOT Film as Completed):**
  - `P1-01`: Chart-to-HTML Semantic `<table>` Extractor (`POST /worker/extract-chart`).
  - `P1-02`: Formula Risk Highlighter (`-`, `^`, `_`, `\le`, `\frac`) & Indonesian Formula Structure Summary.
- **Explicitly Out of Scope (Never Show):**
  - Global Super-Admin `/admin`, live lecture captioning, Tagged PDF/UA export, Braille BRF/PEF, Moodle/Canvas LTI, disability/medical profile fields.

---

## 4. Pre-Filming Checklist (Before Running `scripts/demo`)

- [ ] `apps/web` has passing `npm run typecheck && npm run build` (QA verdict = **`GO`**).
- [ ] Onboarding tour modal is dismissed (`localStorage.setItem('equadoc_onboarding_dismissed', 'true')`) so popovers never block clicks or cover UI in stills.
- [ ] Seeded synthetic STEM course (`MA1201 Calculus II` — `bab-4-integral`) is loaded with clean English copy and zero real student PII.
- [ ] Every generated still in `demo-out/` is visually inspected before moving from Scene 3 (pilot) to Scenes 1, 2, 4, 5, 6.
