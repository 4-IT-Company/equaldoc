# Seeded-error reviewer test

**Status: not run yet.** No result may be quoted until the table below is filled in.

**Question:** when a draft equation is wrong, does the side-by-side review catch it?

## Before the first reviewer

Run everything on your own computer. The script refuses any other address, so planted mistakes never reach the live site.

1. Start the worker, following the main README, with `VISION_PROVIDER=mock`. No AI quota is used.
2. If `apps/web/.data` exists, rename it to keep it. Then start the web app with no database, in Bash (Git Bash on Windows) from `apps/web`. Windows PowerShell removes a variable set to `""`, so the app would read `.env.local` and connect to the real database:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= SUPABASE_SERVICE_ROLE_KEY= FASTAPI_WORKER_URL=http://127.0.0.1:8000 npm run dev
   ```

## For each reviewer

1. Run `python seed.py`. It plants 5 mistakes in 11 equations and prints a review link.
2. Open the link, sign in as the teaching assistant, and give the reviewer a copy of [answer-sheet.md](./answer-sheet.md). The left panel shows the equation read from the file, and the right shows the draft.
3. Say: "Some of these equations may be wrong. Mark each one correct or wrong." Don't say how many, don't help, and don't show them `answer_key.json`.
4. Start a timer at the first equation and stop it at the last.
5. Compare the sheet with `answer_key.json` and add a row below. Record the reviewer's role, never their name.

**Reset for the next person:** run `python seed.py` again and use the new link. Every run adds a fresh, unchecked deck.

**When finished:** stop both programs, delete `apps/web/.data`, and put back the folder you renamed.

## Results

| Reviewer (role, not name) | Mistakes caught (of 5) | Correct equations wrongly rejected (of 6) | Minutes |
| --- | ---: | ---: | ---: |
| | | | |

**Limits:** the mistakes are the same for everyone, so reviewers must not talk to each other before they finish. The test shows whether people notice a draft that differs from the original. It does not show whether they would notice a mistake made while reading the file, because both panels would then match. The sample is small, and reviewers who helped build EqualDoc know the tool. Say so when reporting results.
