# 2022 CSE Prelims GS Paper I

Reviewed 2 December 2026. The Series A booklet contains 100 questions. The final key scores 99 and drops Q61. The import retains 40 canonical IDs and adds 60 source occurrences, including the withdrawn slot.

## Source and review gates

| Gate | Evidence |
| --- | --- |
| R1 Source | Passed. The complete 48-page official download matches the supplied booklet byte for byte. The Series A code is VGYH-U-FGT. The 21 English question pages run from PDF page 3 through page 43. |
| R2 Reconciliation | Passed. Matched 40 legacy occurrences by printed number, stem and all four options. No duplicate aliases, conflicting keys or unresolved slots were found. |
| R3 Reproduction | Passed. Two visual passes covered all 100 questions, with eight matching tables and the printed units in Q44. The second pass used a fresh rendering of the supplied booklet in reverse order. No source figures were needed. |
| R4 Classification | Passed. All 99 scored questions appear in the published GS syllabus under existing topic groups. The projection audit and Trends tests verify the same 99 eligible records. |
| R5 Answer evidence | Passed. The captured original UPSC PDF, ForumIAS mirror and supplied key share the same hash. Horizontal and vertical readings agree on all 100 cells. Q48 displays A with a small adjacent mark and no explanatory legend. The audit preserves the mark, and the practice key accepts A. |
| R6–R7 Application and grading | Passed. Hash guards preserve the reused IDs and source history. The snapshot has 99 questions without answer fields. All 396 choice evaluations, a historical choice and the Q61 exclusion passed. |
| R8 Practice | Passed. Chromium covered paper launch, countdown selection, navigation, mobile reload, saved choice, scoring, results, search, Trends and source links. |
| R9 Export | Passed. All 13 pages were visually inspected. The PDF has 99 source-numbered prompts, 396 choices, the 99 official answers and a Q61 drop notice. Print spacing keeps the complete answer table together and preserves the existing font size. Delayed and missing required-figure print regressions passed. |
| R10 Local release checks | Passed. Production build and 331 automated tests, three SOP tests, six focused Chromium scenarios, deterministic generator checks and clean diff. Changed-file lint reported zero errors and three existing warnings. |

The score dispositions are 99 official-final and one withdrawn. There are zero provisional, independently verified, duplicate or quarantined slots. Series A Q61 has no score effect. The supported exam scoring is +2 for correct, −2/3 for wrong and zero for blank, with 198 available marks in the reviewed practice paper.

The archived key preserves the original UPSC file even though its historical direct link returns 404. [Official exam listing](https://www.upsc.gov.in/active-examinations/civil-services-preliminary-examination-2022/) · [Original booklet](https://www.upsc.gov.in/uploads/2026/07/general-studies-paper-i-7-1.pdf?download=1) · [Archived original key](https://web.archive.org/web/20230704133000id_/https://www.upsc.gov.in/sites/default/files/AnsKey-CSP-2022-Paper-I-040723.pdf)

## Production verification

The production deployment for `db1a6d0` reported success. Live checks on the [paper page](https://upscpuraan.vercel.app/papers/cse-2022-gs-i) confirmed the served key hash, all 396 choice evaluations, the Q61 exclusion, 99 GS syllabus placements and 99 [GS Trends](https://upscpuraan.vercel.app/trends?exam=CSE&view=cse-gs) assignments. Chromium passed full-paper launch, reload, submission and results.

The first production PDF had all answers, but the last row continued onto a second page. The print stylesheet now sets explicit answer-key line spacing and tighter page spacing at the same font size. The browser check waits for the actual print-ready state before taking a PDF, and the local rerun produced 12 question pages and one answer-key page with all 99 answers.

## Audit records

- [Paper register](../content/audits/cse-2022-gs-i-paper-register.json)
- [Source signoff](../content/audits/cse-2022-gs-i-source-signoff.json)
- [Key readings](../content/audits/cse-2022-gs-i-key-transcriptions.json)
- [Question ledger](../content/audits/cse-2022-gs-i-review.json)
