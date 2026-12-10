# CAPF 2018 Paper I release report

The 12 August 2018 General Ability and Intelligence booklet is Series A, BTS-U-GHYT. The supplied booklet matches UPSC's bilingual PDF byte for byte. Its English questions are on odd PDF pages 3–43, with English instructions on page 48. [UPSC exam record](https://www.upsc.gov.in/active-examinations/central-armed-police-forces-acs-examination-2018/) · [Original UPSC booklet](https://www.upsc.gov.in/uploads/2026/07/general-ability-and-intelligence-6.pdf)

The former UPSC key URL returned 404 and its checked migrated path did not serve the PDF. The four-series archived scan matches a separately downloaded copy byte for byte. Row-first and column-first visual transcriptions agree on each Series A cell. UPSC dropped Q41, Q92, Q108 and Q124. All four retain the printed number and choices in full-paper practice and export, with zero contribution to the score and Trends. [Former UPSC key URL](https://upsc.gov.in/sites/default/files/AnsKeyCAPF-2018-06092019.pdf) · [Archived final key](https://iasexamportal.com/sites/default/files/Answer-Key-UPSC-CAPF-ACs-Examination-2018.pdf)

Thirty-three existing canonical IDs and records retain their answer and content revision history. Ten of these IDs begin with CDS because the old imports were previously traced to this CAPF booklet and corrected. The duplicate alias for Q116 retains its historical exclusion and the canonical CAPF ID represents the only new practice occurrence. The release adds 92 missing records.

The source review checked the original wording, options and formulas against the booklet and a separate OCR layout. Q17, Q19 and Q55 preserve original-source diagrams. Q59–66 share one printed set of directions and four choices, carried by each standalone question and grouped in print. The classification review covers all 125 slots, including Q16 and Q27 under Groundwater and Karst Landforms and Q37 under Coral Reefs and Atolls. The 121 scored items contribute once each to CAPF Trends by their primary topic. Practice applies +2 for correct responses, −2/3 for wrong responses and zero for blanks or dropped questions, out of 242.

The production build, all 393 automated tests, and the practice browser test passed. All 13 PDF pages were inspected, including each original figure, the shared directions, the four dropped questions, and the 125-row answer key.

## Cross-exam thematic review

Two answer-blind reviewers independently decided all 1,089 eligible question and preparation-view pairs. They agreed on the outcome and both layout placements for 1,021 pairs (93.76%). The confidence and rationale checks accepted 954 pairs directly. Distinct adjudicators resolved the remaining 135 pairs (12.40%). There were no unresolved decisions or tag disagreements. All 121 scored questions now have at least one thematic placement. Scope is 119 Prelims and two defence-only. There are 105 Static and 16 Event-based questions. Event-based records use dates or named data periods from the source evidence.

| Preparation view | Earlier memberships | Reviewed memberships | Unique questions |
| --- | ---: | ---: | ---: |
| NDA GAT General Studies | 46 | 85 | 82 |
| CDS General Knowledge | 46 | 105 | 101 |
| CSE GS Paper I | 46 | 103 | 99 |
| NDA GAT Science | 0 | 22 | 21 |
| NDA Mathematics | 0 | 12 | 12 |
| CDS Elementary Mathematics | 0 | 15 | 15 |
| CSE CSAT | 0 | 20 | 20 |
| NDA GAT English | 0 | 0 | 0 |
| CDS English | 0 | 0 | 0 |
| All views | 138 | 362 | 121 across views |

The review retains 89 exact memberships, adds 273 and removes 49. The final 362 entries comprise 350 primary and 12 secondary placements. The secondary placements reflect independently necessary concepts in Q59, Q61, Q84 and Q116. Every entry retains CAPF as its source, including reused IDs whose spelling predates the source correction. Q39 and Q91 stay in the two defence GS libraries with no CSE placement.

Q18 and Q44 enter NDA Mathematics under Sets and Venn diagrams. Q17 and Q20 require angle and arc relationships and enter Angles and measures. Q36 enters CDS Mathematics and CSAT for volume and capacity. NDA's analytical sphere syllabus covers the equation of a sphere. Q1 and Q2 distinguish total internal reflection from optical instruments. Q30 uses Basins and watersheds. The scope additions have explicit sibling boundaries and evidence. [Taxonomy calibration](capf-2018-i-thematic-boundaries.md)

The archived grading answer is preserved throughout. The notes for Q52 and Q63 document discrepancies in attribution and historical chronology. Q89 uses the share-purchase agreement announcement date, and Q111 preserves the published programme wording. [Taxonomy and source notes](capf-2018-i-thematic-boundaries.md)

The deterministic check is `node --import tsx scripts/build-capf-2018-i-thematic-release.mjs --check content/staging/capf-2018-i-thematic-review-a.json content/staging/capf-2018-i-thematic-review-b.json content/staging/capf-2018-i-thematic-adjudication.json`. It checks both layouts, the frozen source roster and withdrawal policy. [Review A](../content/staging/capf-2018-i-thematic-review-a.json) · [Review B](../content/staging/capf-2018-i-thematic-review-b.json) · [Adjudication](../content/staging/capf-2018-i-thematic-adjudication.json)

The production build and 544 automated tests passed. The legacy runtime matched all 362 reviewed memberships. The built preview reconciled all 21,088 thematic memberships against the verified starting inventory and the 119 separate NDA I 2014 Mathematics additions. Chromium verified original-paper practice and the phone-sized search-to-practice journey. WebKit verified the same phone-sized thematic journey. The original-paper snapshot matched all 125 printed slots and 625 grading cases. Its 13 PDF page rasters matched the prior deployed version.
