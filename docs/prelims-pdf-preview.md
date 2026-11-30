# UPSC Prelims PDF syllabus preview

The preview uses the seven GS Paper I headings and 183 checklist topics from pages 6–13 of the supplied syllabus PDF. A versioned crosswalk maps the existing topic IDs. Question-by-question decisions carry the expected source text hash. The catalogue retains the original question IDs, paper membership, answer evidence, option order and historical test records.

## Inventory

The counts were taken from UPSC Puraan `main` at `0dc176d` and reproduced after integrating the mobile browsing update at `b4ad922`. The counts below use each view’s own exam source and exclude CAPF, other papers and existing held records. Cross-source practice can show additional counts.

| Source | Eligible baseline | PDF topics | Exam-specific topics | Original paper only |
| --- | ---: | ---: | ---: | ---: |
| NDA GAT GS | 1,267 | 1,103 | 154 | 10 |
| CDS GK | 304 | 288 | 16 | 0 |
| CSE GS Paper I | 753 | 722 | 0 | 31 |
| **Total** | **2,324** | **2,113** | **170** | **41** |

The audit assigns one outcome in the table to each ID. A question can have multiple genuine placements in the explorer. Selecting overlapping scopes produces a unique set.

## Verification

- Use `node scripts/audit-prelims-pdf.mjs --details` to regenerate paper counts, exception reasons, the deterministic spot-check sample and affected rules.
- Use `node --test tests/prelims-pdf-syllabus.test.mjs` after the production build for API checks. The browser suite is `tests/browser/prelims-pdf-syllabus.spec.ts`.
- Set `UPSC_PDF_GS_PREVIEW=1` in an ignored `.env.local` for local Vinext development. The preparation pages and the snapshot API must use the same setting.
- The 42-question placement pilot used NDA II 2024, CDS I 2025 and CSE 2013. CDS I replaced the planned CDS II sample because the current release contains the former as the complete 120-question CDS import.

## Release status

Vercel production enables the PDF syllabus. Setting `UPSC_PDF_GS_PREVIEW=0` restores the previous catalogue without changing source records. The placement audit accounts for the entire active cohort, including the source-only exceptions. The audit ledger records the exact membership rechecked after the first spot-check found stale legacy classifications. The answer-evidence checks can resolve relocated files using the SHA-256 evidence cache. The cache is local and each file must still match its original expected hash.
