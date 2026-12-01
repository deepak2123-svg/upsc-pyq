# 2024 CSE Prelims GS Paper I

The release accounts for 100 printed Series A questions. The final key scores 97 and drops Q20, Q52 and Q57. The 46 eligible legacy questions and the previously withdrawn Q20 retain their canonical IDs. The other 53 source occurrences are newly represented, including the two other withdrawn questions.

## Source and answer evidence

- The 48-page official bilingual booklet and the supplied PDF are byte-identical. The English source questions are on odd-numbered PDF pages 3–43. Both covers identify Series A and code KSPC-P-GSPO. [UPSC examination listing](https://www.upsc.gov.in/active-examinations/civil-services-preliminary-examination-2024/) · [Original question paper](https://www.upsc.gov.in/uploads/2026/07/general-studies-paper-i-4-1.pdf)
- The two archived copies of UPSC’s four-page final key are byte-identical to the supplied key. The original issuer link returns 404. Separate readings of the rows and columns on Series A key page 1 agree on all 100 source slots, including the three X marks and the handwritten D in Q71. Zeros after Q100 are unused template cells. [ForumIAS copy](https://forumias.com/blog/wp-content/uploads/2025/05/AnsKey-CivilServicesPExam-2024-GeneralStudies-I-210525.pdf) · [InsightsIAS copy](https://www.insightsonindia.com/wp-content/uploads/2025/05/AnsKey-CivilServicesPExam-2024-GeneralStudies-I-210525.pdf)

## Reconciliation and presentation

- Q45 had answer C in the legacy bank. The final key gives B, with the same wording and order of the A–D choices. Grading uses B and retains the submitted answer when an earlier attempt is reopened.
- The Net-Zero Industry Act question retains its canonical ID and is displayed with its printed number, Q96. Saved attempts keep their existing question and show the corrected source reference. The distinct parliamentary procedure question printed at Q95 has its own canonical record.
- Two source passes checked all English prompts, option positions and nine tables. One approved primary GS placement per question drives Trends. The existing syllabus provides all placements. Questions excluded by the key appear in the audited coverage, results and export.
- PYQ search and standalone question pages use the reviewed CSE question bank. The legacy Q96 link still opens the same question, with the corrected source number and a link to PDF page 41. CSAT search results link into the dedicated CSAT preparation view.

## Reproduction files

- [Paper register](../content/audits/cse-2024-gs-i-paper-register.json)
- [Source signoff](../content/audits/cse-2024-gs-i-source-signoff.json)
- [Key readings](../content/audits/cse-2024-gs-i-key-transcriptions.json)
- [Question ledger](../content/audits/cse-2024-gs-i-review.json)

## Local release verification

The production build and 318 automated tests passed. All five Chromium scenarios passed, including the 2025 CSAT regression. The 14-page PDF was visually checked. All 97 scored questions, 388 option positions, 97 key entries and three withdrawal notices were confirmed in the export.

## Production verification

Commit 63ac9d5c2b1c0d83f6c4bf6461d1d3216a8ecc09 deployed successfully. Live checks matched the 97-question answer-free roster, 388 grading cases, three exclusions and the preserved key hash. Two production Chromium scenarios passed on the first run. The search and legacy-link scenario passed on retry after a browser network change. [Live paper](https://upscpuraan.vercel.app/papers/cse-2024-gs-i) · [Vercel deployment](https://vercel.com/deepakkarnal321-1406s-projects/upscpuraan/6F34aEYJzMTygRK4vb98Exe6PkqK)
