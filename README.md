# EqualDoc

**Slides and PDFs, equal for every student.**

[Live site](https://equaldoc.vercel.app) · [Sample lesson, no login](https://equaldoc.vercel.app/courses/calc-2/read/bab-4-integral#reader-heading-calc4-eq-08) · [Demo accounts](https://equaldoc.vercel.app/login)

Imagine sitting in a calculus class with your eyes closed. The lecturer puts up a slide, and the software on your laptop reads it to you.

![Three panels about one calculus slide. The class sees an equation made of two integrals that add up to 19 over 6. A blind student hears the title and then only the word "graphic". In EqualDoc, the student hears the whole equation, from "A is equal to" to "19 sixths".](./docs/images/what-a-screen-reader-says.png)

That software is called a screen reader. It turns what is on a screen into speech, and many blind people use one for everything they do on a computer. It can read text. When an equation or a diagram is only a picture, it can read out a description, but somebody has to have written one.

## Usually, nobody has

We checked 22 PowerPoint decks from our own courses.

![A grid of 457 squares, one for each image. Only 57 are filled in. The other 400, or 87.5%, are empty because those images had no description.](./docs/images/undescribed-images.png)

Lecturers are not careless. Describing every figure by hand is slow, and equations are harder still. In Indonesia, where we study, 3,128 students with disabilities attend 282 campuses, and visual disability is the largest recorded group ([sources](./evidence/sources.md)).

A blind student can ask a friend for the answer. Here it is 19/6. But the lesson was why the area splits into two parts, and that is hard to pass on in a whisper during class.

## What EqualDoc does

EqualDoc turns a lecture deck into a web page that a screen reader can explore. Bullets become real lists, charts made in PowerPoint become tables with their numbers, and diagrams get a description that follows their parts in order:

![A lesson page with a diagram of Bob sending Alice a locked message. Under it are a short description and five bullet points that follow the message from Bob to Alice.](./docs/images/diagram-described.png)

Equations become MathML, a web format that stores the structure of the maths. The student can hear a whole equation, or step inside it and move from the limits to the fraction at their own speed.

Many students with low vision read with their eyes. For them, the same page has a Reading view: sizes up to 200%, black on white or white on black, a choice of three fonts, and wider spacing. The browser remembers the settings, and the downloaded lesson has the same menu.

![The same slide twice. On the left is the standard view. On the right it is white on black at 200%, with larger text and a larger equation.](./docs/images/reading-view.png)

AI writes the first draft of whatever the deck is missing. Nobody has to start from an empty box, but a draft can be wrong.

## Why a person checks every equation

This was in our own sample lesson:

![The same equation twice. The first has an upper limit of 3 and is labelled as valid notation that passed every automatic check and is wrong. The corrected one has an upper limit of 2.](./docs/images/valid-but-wrong.png)

A sighted student might notice that the 3 doesn't match the graph. A blind student has no graph to check it against.

So a teaching assistant or volunteer compares each equation with the original and approves it. There is no "approve all" button for equations, and the lesson can't be published while one is unchecked. The symbols people misread most often are highlighted.

![The review screen. On the left is the equation from the slide file, with an upper limit of 2. On the right is a draft with an upper limit of 3. A button at the top says "Publish Locked (2 left)".](./docs/images/review.png)

Descriptions of pictures can still be published unchecked, because one missing caption shouldn't hold back a whole lesson. The student then hears "Not checked yet" beside it.

## Past the answer

Hearing the equation tells a student where the area splits. To get at why, our sample lesson asks first, then opens the reasoning one line at a time. A reviewer has approved each step.

![A box asks "Think first: Where does the area split, and why?" Below it are four steps, each with a plain reason and one line of maths, ending in 3/2 plus 5/3 equals 19/6.](./docs/images/walkthrough.png)

If a step or a figure is still unclear, the student can send that exact part back to the reviewers, and the fix goes out as a new version. The lesson also downloads as one file, pictures included, for places with no internet.

## Try it

1. Open the [sample lesson](https://equaldoc.vercel.app/courses/calc-2/read/bab-4-integral#reader-heading-calc4-eq-08). You don't need an account. If you have a screen reader, close your eyes and use it: Narrator is built into Windows, VoiceOver into Mac, and [NVDA](https://www.nvaccess.org/download/) is free.
2. Go to the [login page](https://equaldoc.vercel.app/login) and click the teaching assistant card. Open `MA1201`, then "How RSA Keeps Messages Private". Two equations and one diagram are waiting for you, and publishing stays locked until the equations are checked. If another visitor finished them first, click **Sample deck** for a fresh copy.
3. Choose **Reader** at the top of the page to see lessons the way a student does.

## What we know so far

| What we tested | Result |
| --- | --- |
| A fully blind member of a community in Surabaya listened to a formula from an earlier version | Said it aloud, and it matched the written formula |
| [55 made-up equations](./evidence/pilot-formula/) converted to MathML | All 55 were valid on the first try |
| [Finding equations in PDFs](./evidence/pilot-pdf-accuracy/RESULTS.md), 27 made-up pages | 6 of 15 before our changes, 15 of 15 after |
| [48 real course files](./evidence/pilot-pdf-accuracy/REAL_CORPUS.md) | No crashes |
| [Automated accessibility check](./evidence/a11y-audit/AXE_AUDIT_REPORT.md) on 9 screens | No violations found (WCAG 2.2 AA) |
| [NVDA run through the lesson, download and review screens](./evidence/nvda/FINDINGS.md) | Equations read as maths. It also found faults the automated check had missed |

The session in Surabaya was early and informal. We have not run a controlled study, so we can't yet say how much students learn this way. Nobody with low vision or dyslexia has tried Reading view yet. We also don't know how many wrong equations a reviewer catches. A [test with five planted mistakes](./evidence/seeded-errors/) is ready for that and has not been run.

Some limits are already clear. Our deck count comes from one campus and includes template images that nobody marked as decorative. Scanned PDFs and complex charts lean more on AI, so they need more checking. For equations typed in PowerPoint, the review screen shows what we read from the file, so a reading mistake would look the same on both sides.

## How it compares

| | Equations in PowerPoint | A person must approve each equation | Students can send one part back |
| --- | --- | --- | --- |
| **EqualDoc** | Converted to MathML | Yes | Yes |
| **Anthology Ally** | Help page covers Word equations only | Not described | Not described |
| **Mathpix** | Accepts PowerPoint, returns MathML | No built-in check | Not described |

This is based on their public pages in December 2026, listed in [sources](./evidence/sources.md).

## How it is built

```mermaid
flowchart LR
    A["Lecture deck<br/>PowerPoint or PDF"] --> B["Worker<br/>Python, FastAPI"]
    B -->|"only what is missing"| C["Gemini<br/>drafts"]
    C --> D["Review<br/>a person checks"]
    B --> D
    D -->|"all equations checked"| E["Lesson<br/>web page or one file"]
    E -->|"this part is unclear"| D
```

| Part | Technology | Job |
| --- | --- | --- |
| Web app | Next.js, React, TypeScript | Upload, review and reading |
| Equations | Temml | Turns LaTeX, a text format for maths, into MathML |
| Worker | Python, FastAPI, python-pptx, PyMuPDF | Reads slides and PDFs. Equations typed in PowerPoint come straight from the file, without AI |
| Drafts | Gemini | Describes pictures and reads equations trapped in them |
| Data | Supabase (Postgres, Auth, Storage) | Accounts, private files and access rules |

The publishing rule sits in the database as well as the app, so skipping the app doesn't get around it. Equations on scanned slides are the exception, and only the app blocks those.

Course files are visible only to members of the course. EqualDoc never asks for a student's disability status.

## Run it yourself

With Docker, no accounts or keys are needed. After the first build it runs offline, with placeholder text in place of AI drafts:

```bash
docker compose up --build -d
```

Open `http://localhost:3000`. More commands are in the [offline guide](./docker/README-OFFLINE.md).

<details>
<summary>Run the web app and worker for development</summary>

Start the worker. Set `VISION_PROVIDER=mock` in `.env` to work without a Gemini key.

```bash
cd apps/worker
python -m venv .venv
# Windows: .\.venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

In a second terminal, start the web app:

```bash
cd apps/web
npm ci
cp .env.example .env
npm run dev
```

Without Supabase settings, the app keeps its data in a local file. To use Supabase, run the files in [`supabase/migrations`](./supabase/migrations) in filename order in its SQL Editor, then fill in the Supabase values in `.env`.

Checks, from `apps/web`:

```bash
npm run typecheck && npm run lint && npm run build
npm run audit:a11y   # needs the app running
```

</details>

The code is in `apps/`, the database rules in `supabase/`, and the tests behind the numbers above in `evidence/`. The [project spec](./docs/ssot/EqualDoc.md) and [user flows](./docs/ssot/FLOW.md) are in Indonesian.

## About this entry

EqualDoc began as [Equadoc](https://github.com/Rkaaaa404/equadoc), which the same team built for STACK 2026, where it was a Top 10 finalist. The [`pre-constructed-2026`](https://github.com/4-IT-Company/equaldoc/tree/pre-constructed-2026) tag marks where that work ended. For ConstructEd 2026 we added the step-by-step reasoning, Reading view, the 22-deck audit, a review screen that keeps the original equation in view, the NVDA tests, the planted-mistake test, two original lessons and a full database setup.

| Team 4 IT OTW Big Tech | Focus |
| --- | --- |
| Evan Christian Nainggolan | Team lead, web app and security |
| Rayhan Agnan Kusuma | Design and disability outreach |
| Rayka Dharma Pranandita | Parsing, backend and deployment |
| Naufal Ardhana | Testing, accessibility and documentation |

We used AI coding assistants for code, tests, documentation and the two sample lessons.
