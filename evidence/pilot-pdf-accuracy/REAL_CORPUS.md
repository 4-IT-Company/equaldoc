# Equadoc parser on real lecture materials

## Real course materials (aggregate only)

48 lecture files from five IT courses, parsed locally. Crashes: 0. File names, text and images are not recorded.

| Kind | Files | Pages | Issues before | Issues after | formula_bitmap before | formula_bitmap after | Tables after | Mean readiness before | Mean readiness after | Parse time after (s, total / max file) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Browser-printed slide PDFs (each page one image plus a text footer) | 16 | 217 | 435 | 217 | - | 0 | 0 | 0.0 | 0.0 | 30.1 / 2.2 |
| PDFs without producer metadata | 1 | 19 | 47 | 30 | - | 0 | 0 | 28.8 | 54.5 | 2.7 / 2.7 |
| PowerPoint-exported PDFs (untagged) | 2 | 46 | 231 | 76 | - | 0 | 2 | 17.9 | 41.3 | 12.6 / 6.9 |
| Word-exported PDF modules | 7 | 202 | 142 | 82 | 38 | 30 | 18 | 59.5 | 69.1 | 68.9 / 14.3 |
| PowerPoint decks (.pptx) | 22 | 834 | - | 782 | - | 0 | 21 | - | 48.1 | 10.9 / 2.6 |

Issues after, by type:

- Browser-printed slide PDFs (each page one image plus a text footer): image_only_slide 217
- PDFs without producer metadata: missing_alt 27, missing_title 3
- PowerPoint-exported PDFs (untagged): image_only_slide 7, missing_alt 61, missing_title 8
- Word-exported PDF modules: formula_bitmap 30, missing_alt 44, missing_title 8
- PowerPoint decks (.pptx): chart_image 2, formula_omml 243, missing_alt 300, missing_title 237

Formula recall on the Word-exported modules (Cambria proxy: 32 displayed equation lines in 3 of the Word files; by font: Cambria italic only 23, Cambria italic with Cambria Math symbols 9): before 14/32 (44%), after 32/32 (100%).

- Formula precision on the Word-exported modules, checked by hand on every crop: 30/30 formula_bitmap issues are real mathematical notation (two are arrow expressions inside a table, which still need accessible math). Several multi-line equations merge into one crop. Rules that an earlier draft got wrong (table rows, table cells, a code listing, italic captions, numbered equations, equations beside a second column) are now regression tests.
- Limits of this check: the 32 proxy lines come from 3 of the 7 Word files; 23 are Cambria Italic text only and 9 mix in Cambria Math symbols (for example ⟩ and ⊗). The italic rule was tuned on these same files, so this is not an independent accuracy figure, and documents built mainly with Word's Equation Editor were not tested separately.
- Browser-printed slide PDFs: every page is one screenshot, so readiness stays 0 until OCR text is confirmed. Each page raises a single image_only_slide issue with a Vision OCR draft instead of three issues (image_only_slide, missing_alt, missing_title); stats still count the missing alt text and title, so the web's readiness is 0 too.
- PPTX has no frozen Before parser, so only After is shown. Most PPTX missing_title issues come from decks that put titles in ordinary text boxes; each carries a draft_heading taken from the top text, so the reviewer confirms with one click. formula_omml issues are real Office equations, one per equation by design (individual sign-off), so decks full of equations score 0 until they are verified.
- Readiness uses one definition in the worker and the web app: checks are every formula, every image and every slide title; images with alt text and slides with a title pass, and formulas pass only after a reviewer verifies them. Worker and web scores therefore match, and verifying every issue brings a document to 100.
- Parse time is on a laptop CPU, one file at a time, without Vision calls.
