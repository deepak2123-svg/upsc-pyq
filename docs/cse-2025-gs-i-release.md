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

## Thematic review source reconciliation

Two independent visual comparisons read the 100 English questions and 400 options in the official Series A booklet. The column-first and row-first transcriptions agreed on all 100 key entries. The display revision restores the lake name in Q23, the two omissions in Q55, and the printed wording in Q70. The generated review ledger records the guarded changes and the original source hashes. Chromium and WebKit verified the full official paper at 390 × 844, including the printed key, the question palette, the retained answer after reload, and the score. The Chromium A4 print has 13 pages, 100 questions, 400 options, and 100 matching key entries. [Visual reconciliation](../content/audits/cse-2025-gs-i-display-restoration.json)

## Taxonomy boundaries in preparation v1.15

All five boundaries concern stable subject knowledge. The source exam remains recorded independently of the preparation view.

| Leaf | Includes | Sibling boundary and near miss | Positive examples |
| --- | --- | --- | --- |
| Drones and their applications | Uncrewed-aircraft configurations, flight capabilities and applications. The legacy leaf serves NDA Science and the shared science sections in CDS GK and CSE GS. The PDF leaf extends to CDS GK. | Robotics covers general robotics and control. CAPF 2021 Q115 asks the country of origin of a particular military platform. | CSE 2025 Q42 on UAV flight features and CSE 2020 Q42 on drone applications. |
| Military explosives | Recognition of explosive materials as a class in defence technology across NDA GS, CDS GK and CSE GS. | Platform categories and dated procurement belong in their own leaves. NDA 2015 I Q52 asks about a material property in chemistry. | CSE 2025 Q46 distinguishes classes of defence materials. Identifying an energetic material by its broad explosive role is another fit for the same boundary. |
| Ministerial affiliation of public bodies | Administrative reporting relationships of Union bodies in CSE GS. | Statutory bodies covers legal powers and status. CSE 2021 Q84 identifies responsibility for implementing a specific Act. | CSE 2025 Q57 on ministry and public-body pairs and the administrative relationship examined by CAPF 2015 Q43. |
| Military aircraft recognition | Recognising established aircraft roles and model families. The existing stable legacy leaf now supports CSE GS as well as the defence preparation targets. | A dated purchase or induction belongs with the associated development. UAV flight mechanisms belong under Drones and their applications. | CSE 2025 Q84 on aircraft and roles and the aircraft identification examined by CAPF 2022 Q49. |
| National award selection bodies | The standing composition, appointment or authority of national award juries in all three GS preparation views. | Major awards in Current Events covers award editions and recipients. CSE 2021 Q96 concerns the constitutional treatment and history of civilian awards. | CSE 2025 Q93 on the Gandhi Peace Prize jury and the role of the Padma Awards Committee. |

The award selection boundary follows the documented government procedures. The ministry affiliation boundary is also illustrated by the statutory board and supervising ministry pairs in the Commerce Ministry’s parliamentary reply. [Gandhi Peace Prize jury](https://sansad.in/getFile/loksabhaquestions/annex/175/AU2155.pdf?source=pqals#page=2) · [Padma Awards selection](https://padmaawards.gov.in/About) · [Ministerial affiliation examples](https://www.commerce.gov.in/wp-content/uploads/2024/12/LS-USQ-No.1261-dated.-03.12.2024-1.pdf#page=2)

The boundary recheck covered 28 related questions. It recorded CSE 2020 GS I Q42, CAPF 2015 I Q43 and CSE 2024 GS I Q35 for their own paper reviews. [Boundary review](../content/staging/cse-2025-gs-i-thematic-boundary-review.json)

## Thematic release evidence

Two blind reviews covered all 100 questions and nine preparation views. They chose the same eligibility and placements in both layouts for 743 of 900 view decisions (82.6%). A third reviewer adjudicated 212 view decisions (23.6%) and one timeliness tag. The final Prelims scope has 79 Static and 21 Event-based questions. The previous data had 10 blank tags and seven `Static-linked current` tags, all now resolved to an explicit tag. Three prior Static tags moved to Event-based. The two historical aliases remain excluded from active memberships. [First blind review](../content/staging/cse-2025-gs-i-thematic-review-a.json) · [Second blind review](../content/staging/cse-2025-gs-i-thematic-review-b.json) · [Adjudication](../content/staging/cse-2025-gs-i-thematic-adjudication.json)

| Preparation view | Prior PDF-layout memberships | Final memberships | Final unique questions |
| --- | ---: | ---: | ---: |
| CSE GS | 144 | 114 | 100 |
| CDS GK | 107 | 109 | 95 |
| NDA GS | 107 | 92 | 81 |
| NDA Science | 0 | 23 | 19 |
| **Total** | **358** | **338** | **100 across views** |

The PDF-layout comparison found 149 additions and 169 removals. All other 21,372 memberships matched Update #352. The legacy layout went from 402 to 338 memberships for the paper, with all other 23,137 memberships matching its pre-release capture. The final ledgers carry 43 material additional placements across the eligible views.

Q26 uses Composition and Q33 uses Rotation and Time in CSE GS, CDS GK and NDA GS. NDA Science also covers Q33 under Torque and angular momentum. The comparison confirmed that the GS Landforms leaves have no membership for either question.
