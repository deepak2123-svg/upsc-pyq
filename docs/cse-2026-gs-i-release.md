# CSE Prelims 2026 GS Paper I

## Source and reconciliation

The 24 May 2026 Series A booklet (TDMN-A-ASO) contains 100 numbered questions. The English question pages are PDF pages 3 through 51, on the odd-numbered pages. The official download matches the supplied PDF by SHA-256. The answer evidence is the UPSC provisional key announced on 27 May 2026. The preserved copy matches the supplied file byte for byte. [UPSC question paper](https://www.upsc.gov.in/uploads/2026/07/QP_CSP_2026_GENERAL_STUDIES_PAPER-I_25052026.pdf) · [UPSC provisional-key announcement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2265884&lang=1&reg=20)

| Measure | Count |
| --- | ---: |
| Printed questions | 100 |
| Existing canonical IDs reused | 35 |
| New source records | 65 |
| Provisional-key scored questions | 99 |
| Withdrawn | 1 (Q64) |
| Quarantined or awaiting review | 0 |
| Historical alias held outside the total | 1 (duplicate of Q38) |

The source and answer comparisons are recorded in the [paper register](../content/audits/cse-2026-gs-i-paper-register.json), [source signoff](../content/audits/cse-2026-gs-i-source-signoff.json), [key transcription](../content/audits/cse-2026-gs-i-key-transcriptions.json), and [question ledger](../content/audits/cse-2026-gs-i-review.json). Existing answer letters and source hashes were retained for all reused records. GS placements use the existing syllabus and its production projection.

## Local verification

- The production build and 310 automated tests passed with the existing audit cache set to the recovered files. Each recovered file matched its recorded evidence hash.
- The grading test exercised all 396 choices for the 99 scored questions and confirmed Q64's exclusion. The snapshot kept original question order and answer evidence labels.
- Both Chromium scenarios passed using the production syllabus projection. They cover Papers, Trends, launching, answer persistence, mobile display, results and PDF export.
- The 17-page PDF was rendered and checked. All 99 original question numbers and answer-key cells matched the reference, and Q64 was labelled as dropped. The Q63 and Q98 tables retained four columns.
- The import builder was rerun with identical results and passed its freshness check. Diff checks passed. Changed-file ESLint reported zero errors and four existing warnings.

## Production verification

Commit `1e8cc1ecde0f609c36252198209fdd4f0992bcb9` received Vercel success via GitHub on 1 December 2026. Live verification covered all 99 scored items, all 396 grading outcomes, the original-key SHA-256, Papers, Trends, the syllabus inventory, and both Chromium tests. GitHub status provided deployment evidence because the Vercel connector required reauthentication. [Live CSE Prelims 2026 GS Paper I](https://upscpuraan.vercel.app/papers/cse-2026-gs-i)
