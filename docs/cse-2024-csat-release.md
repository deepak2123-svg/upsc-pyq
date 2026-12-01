# 2024 CSE Prelims CSAT

The release accounts for all 80 printed Series A questions. All 80 are newly imported and scored. There are no exclusions, reused records, aliases or unresolved slots. Reconciliation found no prior 2024 CSAT occurrence in the question bank, and the full-paper practice API had no 2024 CSAT recipe before release.

## Source evidence

- The 48-page official bilingual booklet is byte-identical to the supplied PDF. The English questions are on odd PDF pages 3–43. The covers show Series A and code KSPC-B-GSPT. The source register records each question’s page and any pages needed to recover its context. [UPSC examination listing](https://www.upsc.gov.in/active-examinations/civil-services-preliminary-examination-2024/) · [Original booklet](https://www.upsc.gov.in/uploads/2026/07/general-studies-paper-ii-4-1.pdf)
- The original UPSC final-key URL returned 404 on recheck. Two independently preserved copies of the four-series key and the supplied PDF share the same SHA-256. Independent row and column readings of page 1 agree on all 80 Series A answers. The zeros after Q80 are unused template cells. [ForumIAS archived key](https://forumias.com/blog/wp-content/uploads/2025/05/AnsKey-CivilServicesPExam-2024-GeneralStudies-II-210525.pdf) · [InsightsIAS archived key](https://www.insightsonindia.com/wp-content/uploads/2025/05/AnsKey-CivilServicesPExam-2024-GeneralStudies-II-210525-1.pdf)
- The English cover specifies 120 minutes, 200 marks and a penalty of one-third of the assigned marks for a wrong answer. Each correct answer earns 2.5 marks and blanks earn zero. The qualifying benchmark is 66 of 200. [UPSC cutoff note](https://www.upsc.gov.in/uploads/2026/05/civil-services-examination-2024.pdf#page=1)

## Reproduction and classification

Two visual passes checked all stems, directions, passages, operations, units and choice positions. The 18 shared passages cover 27 questions. Passages for Q13–14, Q23, Q43–44 and Q63 span two pages. Each individual question carries its full context. The PDF prints a repeated passage once and gives its source question number at subsequent occurrences.

The second classification pass confirmed one primary CSAT leaf for each question. Added Units and conversions for Q30 and Clocks and calendars for Q37, Q38 and Q40. The remaining questions use existing CSAT leaves. Papers, search, Trends and the syllabus use the reviewed CSAT roster.

## Audit files

- [Paper register](../content/audits/cse-2024-csat-paper-register.json)
- [Source signoff](../content/audits/cse-2024-csat-source-signoff.json)
- [Key readings](../content/audits/cse-2024-csat-key-transcriptions.json)
- [Question ledger](../content/audits/cse-2024-csat-review.json)

## Local release verification

The production build and all 320 automated tests passed on December 1, 2026. The suite verifies all 320 option-grading cases, unique syllabus placement, shuffled passage context and answer-free practice payloads. The paper SOP checks passed. ESLint reported zero errors and the existing anonymous default-export warning in the combined bank.

Chromium verified the 2024 CSAT and GS flows and the 2025 CSAT regression. The timed 2024 CSAT PDF has 14 pages. Visual review and text extraction checked all 80 source numbers, 320 option positions, the shared passages and all 80 final-key cells. The Chromium flows confirmed the full-paper launch, reload, saved answers, mobile layout, scoring, Trends and links from search to syllabus and source.
