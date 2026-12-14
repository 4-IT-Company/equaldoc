# Equadoc parser on real lecture materials

## Real course materials (aggregate only)

48 lecture files from five IT courses, parsed locally. Crashes: 0. File names, text and images are not recorded.

| Kind | Files | Pages | Issues before | Issues after | formula_bitmap before | formula_bitmap after | Tables after | Mean readiness before | Mean readiness after | Parse time after (s, total / max file) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Browser-printed slide PDFs (each page one image plus a text footer) | 16 | 217 | 435 | 217 | - | 0 | 0 | 0.0 | 0.0 | 27.5 / 2.3 |
| PDFs without producer metadata | 1 | 19 | 47 | 30 | - | 0 | 0 | 28.8 | 80.8 | 2.3 / 2.3 |
| PowerPoint-exported PDFs (untagged) | 2 | 46 | 231 | 76 | - | 0 | 2 | 17.9 | 69.2 | 9.9 / 5.3 |
| Word-exported PDF modules (equations in Cambria Math) | 7 | 202 | 142 | 80 | 38 | 28 | 18 | 59.5 | 95.8 | 55.8 / 11.7 |
| PowerPoint decks (.pptx) | 22 | 834 | - | 782 | - | 0 | 21 | - | 48.1 | 5.4 / 1.3 |

Issues after, by type:

- Browser-printed slide PDFs (each page one image plus a text footer): image_only_slide 217
- PDFs without producer metadata: missing_alt 27, missing_title 3
- PowerPoint-exported PDFs (untagged): image_only_slide 7, missing_alt 61, missing_title 8
- Word-exported PDF modules (equations in Cambria Math): formula_bitmap 28, missing_alt 44, missing_title 8
- PowerPoint decks (.pptx): chart_image 2, formula_omml 243, missing_alt 300, missing_title 237

Formula recall on the Word-exported modules (Cambria proxy, 32 displayed equation lines): before 14/32 (44%), after 32/32 (100%).

- Formula precision on the Word-exported modules, checked by hand on every crop: 28/28 formula_bitmap issues are real equations (several multi-line equations merge into one crop, so 28 crops cover the 32 lines). An earlier draft of the new rules also raised table rows, table cells and a code listing as formulas; those cases are now regression tests.
- Equation-like notation inside table cells (for example a superscripted variable in a header cell) is excluded from the proxy: it belongs to the table, not to a displayed equation.
- Browser-printed slide PDFs: every page is one screenshot, so readiness stays 0 until OCR text is confirmed. Each page now raises a single image_only_slide issue with a Vision OCR draft instead of three issues (image_only_slide, missing_alt, missing_title).
- PPTX has no frozen Before parser, so only After is shown. Most PPTX missing_title issues come from decks that put titles in ordinary text boxes; each carries a draft_heading taken from the top text, so the reviewer confirms with one click. formula_omml issues are real Office equations, one per equation by design (individual sign-off).
- Parse time is on a laptop CPU, one file at a time, without Vision calls.
