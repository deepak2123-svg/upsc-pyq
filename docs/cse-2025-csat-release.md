# 2025 CSE Prelims CSAT

The release accounts for Series A Q1–80. All 80 are newly imported CSE source occurrences and all 80 are scored. UPSC dropped zero questions. The previous production paper catalogue had no 2025 CSAT launch, and reconciliation found no existing CSAT occurrence to reuse.

## Source evidence

- [UPSC examination listing](https://www.upsc.gov.in/active-examinations/civil-services-preliminary-examination-2025/)
- [Original bilingual paper](https://www.upsc.gov.in/uploads/2026/07/QP-CSP-25-GENERAL-STUDIES-PAPER-II-26052025-1.pdf)
- [Official final answer key](https://www.upsc.gov.in/uploads/2026/05/AnsKeyCivilServicesP-Exam-2025-GeneralStudies-II-130526.pdf)
- The 48-page official booklet has code LVPK-T-PST and identifies Series A on both covers. The English questions occupy PDF pages 3–43 on odd folios. The supplied 22-page scan provides another view of the English pages. The official booklet supplies the complete source and English instructions.
- The final key's Series A table is on PDF page 1. The same file was supplied locally and downloaded from UPSC. SHA-256 is recorded in the paper register and in the public answer-key panel. Separate row and column readings of all 80 cells agree.

## Reproduction and syllabus

The review preserved 16 reading passages for 29 questions. The audit records direction, passage and question pages for each item. Practice carries the passage into standalone or shuffled sessions. The PDF shows the passage at its first occurrence and keeps the source question number in subsequent references.

Q10 preserves four distinct equations and the position of each exponent. Q69, Q70, Q73 and Q74 retain the printed wording of option D. The CSAT syllabus gained the Cubes and spatial reasoning leaf because Q15 asks for planar cube cuts and counts unpainted interior pieces. The other questions use existing CSAT placements. The release added no new GS syllabus places.

The paper uses 120 minutes, a correct award of 2.5 marks, a wrong-answer penalty of one-third of 2.5 marks and zero for blanks. The qualifying benchmark is 66 out of 200. Papers, Trends and preparation use the same source identity and eligible roster. The GS Paper I route and the earlier CSAT release remain independent.

[UPSC examination notice](https://www.upsc.gov.in/uploads/2026/05/Civil-Services-Preliminary-Examination-2025-Notice-E.pdf#page=24)

## Reproduction files

- [Paper register](../content/audits/cse-2025-csat-paper-register.json)
- [Source signoff](../content/audits/cse-2025-csat-source-signoff.json)
- [Key readings](../content/audits/cse-2025-csat-key-transcriptions.json)
- [Question ledger](../content/audits/cse-2025-csat-review.json)

## Local release verification

The production build and 316 automated tests passed. Eight Chromium scenarios across the four published or candidate CSE papers passed in the isolated preview, including a timed 2025 CSAT PDF, answer reload, results, coverage and the Trends topic link. The 13-page PDF was visually inspected. Its 80 source headings, 320 option labels and 80 answer-key cells were checked against the reviewed ledger.

## Production verification

Commit 0757ab5c5cf6174d10f466fc9aa079592bd78747 deployed successfully. The live paper returned the 80-question Series A sequence without answers in the practice payload. The official key copy matched its SHA-256, and all 320 grading cases and 80 unique syllabus placements matched the ledger. Both production Chromium scenarios passed, including timed export, reload, results, Papers coverage and the Trends topic link. [Live paper](https://upscpuraan.vercel.app/papers/cse-2025-csat) · [Vercel deployment](https://vercel.com/deepakkarnal321-1406s-projects/upscpuraan/HHfhvXynRQLQqkfSPzC7xxC36t15)
