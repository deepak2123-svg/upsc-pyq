# CSE Prelims 2025 GS Paper I

## Source and question accounting

The official 25 May 2025 Series A booklet (LVPK-O-PSO) matches the supplied question paper byte for byte. It contains 100 questions on the English PDF pages from 3 to 43. The final key served by UPSC is the scoring master. Its SHA-256 differs from the supplied key PDF, and two visual readings of the official copy agree on all 100 Series A answers. UPSC excluded no items. [Examination archive](https://www.upsc.gov.in/active-examinations/civil-services-preliminary-examination-2025/) · [Official question paper](https://www.upsc.gov.in/uploads/2026/07/QP-CSP-25-GENERAL-STUDIES-PAPER-I-26052025.pdf) · [Official final key](https://www.upsc.gov.in/uploads/2026/05/AnsKeyCivilServicesP-Exam-2025-GeneralStudies-I-130526-1.pdf)

| Measure | Count |
| --- | ---: |
| Printed and scored | 100 |
| Existing canonical IDs kept | 52 |
| New canonical records | 48 |
| Withdrawn or unresolved questions | 0 |
| Historical duplicate aliases retained outside paper totals | 2 |

Q54, Q55, Q56 and Q66 keep their existing IDs with the `cds-2025-2025-` prefix and their corrected CSE source attribution. Q62 option B now uses the printed route. Its accepted option remains A. Attempts containing the previous option text retain their saved answers, and Q62 is excluded from their score. The two duplicate IDs for Q21 and Q52 remain available for historical lookup.

All GS placements use existing syllabus leaves. The nine structured tables preserve the unlabelled numbering column. The release records the source and printed page, the displayed accepted option, and the primary and additional placements for each question. [Paper register](../content/audits/cse-2025-gs-i-paper-register.json) · [Key transcriptions](../content/audits/cse-2025-gs-i-key-transcriptions.json) · [Question ledger](../content/audits/cse-2025-gs-i-review.json)


## Local release verification

The production build passed with all 314 automated tests. The tests checked all 400 scoring outcomes, answer-free practice, canonical and duplicate IDs, syllabus placement, and the historical Q62 exclusion. Six Chromium scenarios passed for the released 2025 and 2026 papers. Each of the 15 exported PDF pages was visually checked, and all 100 question numbers, 400 option markers and 100 final-key entries were verified.

## Production verification

Commit 21a10fd33770b0f7fe78a8a465830cac8113eae1 received Vercel success via GitHub on 1 December 2026. Live API verification covered 100 placements, all 400 grading results, the final key hash, and three expected historical exclusions. All six Chromium scenarios passed across the production run and the retry. The initial 2025 PDF check timed out during rollout and passed on the subsequent run. [Live CSE Prelims 2025 GS Paper I](https://upscpuraan.vercel.app/papers/cse-2025-gs-i)
