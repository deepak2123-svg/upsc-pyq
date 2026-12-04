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

## Cross-exam thematic review

Two independent reviews assessed all 80 questions against all nine preparation views. They agreed with high confidence on 652 of 720 view decisions. The remaining 68 received adjudication across 37 questions. All 80 are Static. The 29 reading questions fit each defence English syllabus because their passages provide the knowledge needed to solve them.

The CDS Number system gained **Place value and digit constraints**. It covers decimal digit restrictions, carrying and borrowing, repeated-digit arithmetic, and positions in strings of written numbers. Q29 on column borrowing and Q48 on locating a digit in a concatenated number sequence are positive examples. Q35 instead requires prime-factor multiplicity and belongs in Divisibility. Q58 and Q69 also test this boundary. Arithmetic operations and decimal representation sit within the official CDS Arithmetic syllabus. [UPSC CDS syllabus](https://upsc.gov.in/uploads/2026/05/Combined-Defence-Services-Examination-I-2026-Notice-E.pdf#page=19)

The NDA review used the 24 existing chapters. Standalone commercial percentages and work-rate questions stay in the applicable CSAT and CDS categories. The NDA number-system leaf covers digit structure and divisibility alongside logarithms. [UPSC NDA syllabus](https://upsc.gov.in/uploads/2026/07/Notific-NDA-NA-I-2025-Engl-11122024F-1.pdf#page=18)

- [Independent review A](../content/staging/cse-2025-csat-thematic-review-a.json)
- [Independent review B](../content/staging/cse-2025-csat-thematic-review-b.json)
- [Adjudicated decisions](../content/staging/cse-2025-csat-thematic-adjudication.json)

The release confirms 227 memberships, including 150 additions and seven former CSAT memberships retired. The CSE CSAT library keeps all 80 questions. NDA Maths gains 30 unique questions and CDS Maths gains 38. Each defence English library has 29, including the two already published. Question text, passages, options and official answers retain their source hashes.

Run the read-only publisher check to reproduce the placements from the review decisions.

```sh
node --import tsx scripts/build-cse-2025-csat-thematic-release.mjs --check content/staging/cse-2025-csat-thematic-review-a.json content/staging/cse-2025-csat-thematic-review-b.json content/staging/cse-2025-csat-thematic-adjudication.json
```

## Local release verification

The production build and 316 automated tests passed. Eight Chromium scenarios across the four published or candidate CSE papers passed in the isolated preview, including a timed 2025 CSAT PDF, answer reload, results, coverage and the Trends topic link. The 13-page PDF was visually inspected. Its 80 source headings, 320 option labels and 80 answer-key cells were checked against the reviewed ledger.

## Production verification

Commit 0757ab5c5cf6174d10f466fc9aa079592bd78747 deployed successfully. The live paper returned the 80-question Series A sequence without answers in the practice payload. The official key copy matched its SHA-256, and all 320 grading cases and 80 unique syllabus placements matched the ledger. Both production Chromium scenarios passed, including timed export, reload, results, Papers coverage and the Trends topic link. [Live paper](https://upscpuraan.vercel.app/papers/cse-2025-csat) · [Vercel deployment](https://vercel.com/deepakkarnal321-1406s-projects/upscpuraan/HHfhvXynRQLQqkfSPzC7xxC36t15)
