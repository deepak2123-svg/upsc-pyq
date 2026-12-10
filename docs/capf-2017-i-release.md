# CAPF 2017 Paper I release report

The 23 July 2017 General Ability and Intelligence booklet is Series A, U-GIA-JBOS. The supplied bilingual booklet matches UPSC's PDF byte for byte. The English questions are on odd PDF pages 3–43, and the English instructions are on page 48. [UPSC examination record](https://www.upsc.gov.in/active-examinations/central-armed-police-forces-acs-examination-2017/) · [Original UPSC booklet](https://www.upsc.gov.in/uploads/2026/07/general-ability-and-intelligence-7.pdf)

The original UPSC key URL returned 404 and the migrated path yielded no PDF. The archived four-series scan matched the separately downloaded copy byte for byte. A row-first transcription and a column-first transcription agree on all Series A cells and the Q25 drop. The original wording of Q25, including the printed year 1823, remains available with the dropped label. Q25 contributes zero to scoring and Trends. [Former UPSC key URL](https://upsc.gov.in/sites/default/files/AnsKey-CAPF-2017.pdf) · [Archived final key](https://iasexamportal.com/sites/default/files/Answer-Key-UPSC-CAPF-ACs-Examination-2017.pdf)

Thirty-one existing questions retain their canonical IDs, including two with CDS-prefixed IDs previously traced to this booklet. The duplicate alias for Q26 remains excluded and the canonical CAPF ID represents the single practice occurrence. The release adds 94 records.

The original shared directions in Q1–7 and the investment table in Q110–112 follow their questions into standalone practice. Q116 and Q117 use original-source diagram crops. Q120 keeps its original map. The subject review covers every printed slot, including Q93 under Coral Reefs and Atolls, Q103 under Thunderstorms, Lightning and Tornadoes, and Q110–112 under Tables. All 124 scored questions contribute once to Trends under their primary topic.

The production build, all 396 automated tests, and the browser test passed. All 14 PDF pages, including the three figures, shared table, dropped question and answer key, were rendered and inspected.

## Cross-exam thematic review

Two independent blind reviews covered all 124 eligible questions in each of nine preparation views. They agreed on 1,009 of 1,116 view pairs across both syllabus layouts (90.41%). The confidence and rationale checks accepted 966 pairs directly. Separate adjudicators resolved 150 view pairs and all three tag disagreements. The final ledger covers 121 Prelims questions and three defence-only questions, with 105 Static and 19 Event-based tags. Q25 remains a source withdrawal.

| Preparation view | Earlier memberships | Reviewed memberships | Unique questions |
| --- | ---: | ---: | ---: |
| NDA GAT General Studies | 46 | 94 | 92 |
| NDA GAT Science | 0 | 13 | 13 |
| NDA Mathematics | 0 | 11 | 11 |
| CDS General Knowledge | 46 | 106 | 104 |
| CDS Elementary Mathematics | 0 | 18 | 17 |
| CSE GS Paper I | 46 | 104 | 102 |
| CSE CSAT | 0 | 22 | 19 |
| NDA GAT English | 0 | 0 | 0 |
| CDS English | 0 | 0 | 0 |
| All views | 138 | 368 | 124 across views |

The release keeps 75 placements, adds 293 and removes 63. Its 368 memberships comprise 358 primary and 10 additional placements. Source counts use the original CAPF identity, including the corrected attribution of the reused Q12 and Q41 IDs. Q26's excluded duplicate remains outside new practice.

Q98 enters NDA Mathematics under Sets and Venn diagrams. Q109 enters Arithmetic progressions. NDA Mathematics now includes 66 distinct CAPF questions from all reviewed cohorts. Q71 matches hydropower facilities with their river sites. Q75 tests organic farming practices and Q122 tests the regional distribution of tribal communities. Q53 is a defence-only nonfiction authorship question. [Taxonomy calibration](capf-2017-i-thematic-boundaries.md)

The booklet and scoring remain as issued. The CPI publisher gives Denmark and New Zealand equal first place in Q10, and Denmark is the listed option. Q19 refers to the January 2017 presidential memorandum. Q27 refers to the LIGO special prize announced in May 2016 and presented at the ceremony styled 2017. Q54 concerns the commencement of Japan’s virtual currency payment framework. Q55’s printed birth year differs from the Academy award citation. The official responses remain in place. [Transparency International](https://www.transparency.org/en/cpi/2016) · [US memorandum](https://www.govinfo.gov/content/pkg/DCPD-201700064/html/DCPD-201700064.htm) · [Breakthrough Prize](https://breakthroughprize.org/News/34) · [Japan FSA](https://www.fsa.go.jp/common/about/20170403.html) · [Academy citation](https://sangeetnatak.gov.in/public/uploads/awardees/docs/Kishori%20Amonkar.pdf#page=1)

Use `node --import tsx scripts/build-capf-2017-i-thematic-release.mjs --check content/staging/capf-2017-i-thematic-review-a.json content/staging/capf-2017-i-thematic-review-b.json content/staging/capf-2017-i-thematic-adjudication.json` to reproduce both layouts. The compiler verifies the source and key hashes, the figure assets, the reviewer identities and the recorded before-state. [Review A](../content/staging/capf-2017-i-thematic-review-a.json) · [Review B](../content/staging/capf-2017-i-thematic-review-b.json) · [Adjudication](../content/staging/capf-2017-i-thematic-adjudication.json)

The production build and 549 automated tests passed. The built PDF and legacy inventories each match all 368 placements, and the PDF inventory delta reconciles 21,088 earlier and 21,318 reviewed memberships. Chromium and WebKit passed the phone-sized search-to-practice check. Chromium also verified the full original paper and the delayed or missing diagram guards. All 14 built original-paper page rasters match the previous production export. The initial production baseline print checks timed out on resource readiness. A separate measured run completed the normal print flow and verified all 125 numbers, 500 options and 125 answer-key entries.
