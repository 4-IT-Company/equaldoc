# Seeded-error reviewer test

**Status: not run yet.** No result may be quoted until the table below is filled in.

**Question:** when a draft equation is wrong, does the side-by-side review catch it?

1. Run `python seed.py --base <site> --deck ../../apps/web/samples/synthetic_stem_demo.pptx`. It plants 5 mistakes in 11 equations: a wrong limit, a flipped sign, a lost exponent, a swapped fraction and a wrong index.
2. Give the reviewer the printed link. The left panel shows the equation read from the file, and the right shows the draft. Tell them some equations may be wrong, but not how many. Do not show them `answer_key.json`.
3. Start a timer. The reviewer marks each equation as correct or wrong. Stop at the last equation.
4. Run the script again for each new reviewer.

| Reviewer (role, not name) | Mistakes caught (of 5) | Correct equations wrongly rejected (of 6) | Minutes |
| --- | ---: | ---: | ---: |
| | | | |

**Limits:** the sample is small, and reviewers who helped build EqualDoc know the tool. Say so when reporting results.
