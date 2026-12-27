# NVDA test of the live site, 26 December 2026

NVDA 2026.3 with its built-in MathCAT 0.7.2, Chrome, Windows 11, default Windows voice. `drive.py` sent real keystrokes and logged what NVDA said. **This is a scripted test by the team, not a session with a blind user.**

| Screen | Transcript |
| --- | --- |
| Public sample lesson, arrowing down | `lesson-read.txt` |
| Inside an equation | `lesson-math.txt`, `lesson-enter.txt` |
| Quick keys H and G | `lesson-shortcuts.txt` |
| Downloaded HTML file | `export-read.txt` |
| Student, a lesson with no equations | `student-read.txt` |
| Teaching assistant, review screen | `review-read.txt` |

## What works

- All 6 equations in the sample lesson are read as mathematics, with limits, powers and fractions.
- Enter, or NVDA+Alt+M, steps into an equation and moves through it part by part.
- `H` moves slide by slide.
- Nested lists, tables with row and column headers, and chart data tables read correctly.

## Problems found

| # | Severity | Problem |
| --- | --- | --- |
| 1 | High | The downloaded file has slides out of order: 8, 14, 19, 27, 22, 4, 9, 33. |
| 2 | High | `G` says "no next graphic", although the page says it jumps between described images. |
| 3 | Medium | `x_i^*` is read "x sub i super times". Writing it as `\star` sounds the same, so this is how MathCAT reads it. |
| 4 | Medium | "Copy LaTeX" and "Flag" buttons are read before the heading of the slide they belong to. |
| 5 | Low | Words run together: "Copy LaTeXfor Slide 4", "Flag Elementon Slide 3", "MA1201Week 4", "8sections". |
| 6 | Low | The review table reads the raw LaTeX aloud after the spoken equation. |

## Fixes

Checked again with NVDA on a local build (`after-lesson-read.txt`, `after-shortcuts.txt`), then deployed on 26 December 2026.

| # | Result |
| --- | --- |
| 1 | Fixed. The download lists slides 4, 8, 9, 14, 19, 22, 27, 33. |
| 2 | Fixed. `G` reaches the figures on slides 9 and 22. |
| 3 | Open. |
| 4 | Fixed. Each slide's heading now comes before its buttons. |
| 5 | Fixed for the buttons. "MA1201Week 4" and "8sections" remain. |
| 6 | Open. |

The letter "a" sounds like "eigh" inside equations. That is MathCAT's pronunciation of the variable, not a fault in the page.

## Not covered

Firefox, Edge, braille output, Indonesian speech, and the upload and report forms.
