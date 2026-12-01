# CSE Prelims 2026 CSAT

## Source and reconciliation

The Series A booklet (TDMN-B-AST) contains 80 printed questions. The full UPSC download has 48 pages, with the English instructions on page 48. The supplied 44-page scan contains the same numbered question range. The Series A provisional key scores all 80 questions and drops none. Two visual readings of the preserved key matched every answer letter. The official exam listing was checked for a superseding key on 1 December 2026. [UPSC question paper](https://www.upsc.gov.in/uploads/2026/07/QP_CSP_2026_GENERAL_STUDIES_PAPER-II_25052026.pdf) · [UPSC provisional-key announcement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2265884&lang=1&reg=20)

| Measure | Count |
| --- | ---: |
| Printed questions | 80 |
| Existing canonical IDs reused | 0 |
| New source records | 80 |
| Provisional-key scored questions | 80 |
| Dropped or unresolved questions | 0 |
| Shared direction and passage groups | 12 |

The audit records the English source pages, key readings, signoff and each displayed accepted option. The source supplied the common answer choices for Q1–5 and the passage for Q6–7 across pages 3 and 5. The Q70 score table and Q72, Q73 and Q75 matching lists and answer codes retain their row and column order. [Paper register](../content/audits/cse-2026-csat-paper-register.json) · [Source signoff](../content/audits/cse-2026-csat-source-signoff.json) · [Key transcriptions](../content/audits/cse-2026-csat-key-transcriptions.json) · [Question ledger](../content/audits/cse-2026-csat-review.json)

## Syllabus and scoring

Each question has one primary placement in the CSAT group under CSE Prelims. Four leaves support the actual paper: Explicit information, Counting and arrangements, Written communication formats, and Simultaneous equations and inequalities. Complete-paper scores award 2.5 marks for accepted answers, deduct one-third of that mark for errors and award zero for blanks. The qualifying benchmark is 66/200. [UPSC examination notice](https://upsc.gov.in/uploads/2026/05/Civil-Services-Preliminary-Examination-2026-Notice-E.pdf)


## Local release verification

- The production build and all 312 automated tests passed. Grading was checked against the provisional key for all 320 displayed choices. The snapshot checks covered answer-free responses, the full paper, shuffled practice and standalone access to a shared passage.
- Four Chromium scenarios passed for GS and CSAT. They covered paper selection, saved answers after reload, mobile layout, scoring, results, PDF export and CSAT topic links in Trends.
- All 14 CSAT PDF pages were visually reviewed. The generated file contains 80 original question headings, 320 answer choices, and all 80 matching key cells on its final page.

## Production verification

Commit eac8dc0280a6735bfd3731317d88e3ccc342e185 received Vercel success via GitHub on 1 December 2026. The production check covered all 80 syllabus placements, all 320 grading outcomes, the preserved key hash, the dedicated Trends view, and four Chromium scenarios for GS and CSAT. [Live CSE Prelims 2026 CSAT](https://upscpuraan.vercel.app/papers/cse-2026-csat)
