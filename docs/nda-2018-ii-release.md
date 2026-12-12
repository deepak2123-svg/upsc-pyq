# NDA II 2018 GAT release report

## Source and grading

The 9 September 2018 General Ability Test uses Series A, booklet code YPL-U-AVJ. The 48-page booklet contains 150 numbered questions and 600 choices. Part A English occupies pages 2–11. The English text of Part B occupies odd pages 13–43. The paper allows 150 minutes and carries 600 marks. Each correct response earns 4 marks, a wrong response deducts 4/3 marks, and a blank earns zero. The original-paper launcher retains the existing English (50), Science (44), and GS (56) practice sections. The source register accounts for 129 imported occurrences and 21 reused question IDs. [UPSC booklet](https://www.upsc.gov.in/uploads/2026/07/general-ability-test-14.pdf) · [Paper register](../content/audits/nda-2018-ii-paper-register.json)

Two independent visual passes checked all prompts and choices. The official final key scores all 150 questions and records no drops. The independent column-first and row-first transcriptions agree on every letter. The current UPSC booklet matches the registered original and the archived copy byte for byte. The site's preserved one-page key and the four-page archival key use the same Series A page image. [Archived UPSC key](https://web.archive.org/web/20190921174109id_/https://www.upsc.gov.in/sites/default/files/AnsKey-NDA-II-18-GAT.pdf) · [Preserved Series A key](../public/papers/nda-2018-ii-gat/official-final-key.pdf)

| Source file | SHA-256 |
| --- | --- |
| Original Series A booklet | `388d61af120f621257831f15c708378e0e1665e54a5c149db85c6b9ebf5c4cf7` |
| Archived UPSC final key | `82312e055dfc5620d23e5ee578cd43c57c19d1b1546bc981c39ef791f5294fbd` |
| Preserved Series A key | `fa39449a6cb1ebe58ff8834f4d1c0206f47075eda3c9edc6884d9c795948d42d` |

The restoration records corrections for 98 slots, including 35 material changes. Q16–25 regain the two full comprehension passages, Q46–50 share the full cloze passage, and Q16 restores the printed order of choices B and C. Q73 restores Itanagar in the sunrise question. Q88 and Q93 use complete source crops, and Q109 and Q111 regain previously missing diagrams. Eleven source-page references were corrected. Q147 preserves the printed 2018 date after a high-resolution recheck. [Restoration ledger](../content/audits/nda-2018-ii-source-restoration.json) · [Per-slot source audit](../content/audits/nda-2018-ii-review.json)

Saved attempts retain their question content and submitted choices. A regrade excludes an older version of a materially corrected question from its score. Fresh original-paper attempts use the complete verified source roster and score all 150 questions. The earlier figure assets remain available at their saved URLs. [Source review policy](../content/nda-2018-ii-official-review-policy.json) · [Grading checks](../tests/nda-2018-ii-import.test.mjs)

## Thematic coverage

Two independent blind reviewers each classified all 150 questions in nine preparation views. They agreed on the decision and exact leaves in both layouts for 1,243 of 1,350 view pairs (92.07%). Adjudication resolved 167 view pairs and one timeliness tag. The paper has 106 Prelims and 44 defence-only questions. Both layouts have 409 primary and eight additional memberships. All 150 source questions have at least one thematic home. [Review A](../content/staging/nda-2018-ii-gat-thematic-review-a.json) · [Review B](../content/staging/nda-2018-ii-gat-thematic-review-b.json) · [Adjudication](../content/staging/nda-2018-ii-gat-thematic-adjudication.json)

The review files were completed on 12 December 2026 at 14:39:04 UTC (A), 14:38:25 UTC (B), and 14:44:09 UTC (merged adjudication). Each decision identifies its reviewer and binds to the restored source-text hash.

| Preparation view | Previous PDF memberships | Previous legacy memberships | Primary | Additional |
| --- | ---: | ---: | ---: | ---: |
| NDA Mathematics | 0 | 0 | 1 | 0 |
| NDA GAT English | 50 | 50 | 50 | 0 |
| NDA GAT GS | 55 | 57 | 50 | 2 |
| NDA GAT Science | 46 | 46 | 50 | 1 |
| CDS English | 50 | 50 | 50 | 0 |
| CDS General Knowledge | 55 | 102 | 100 | 3 |
| CDS Elementary Mathematics | 0 | 0 | 1 | 0 |
| CSE GS Paper I | 56 | 58 | 96 | 2 |
| CSE CSAT | 0 | 0 | 11 | 0 |

The final source tags are 141 Static and nine Event-based. Q143 depends on the first Composite Water Management Index, which NITI Aayog issued on 14 June 2018. Q144 depends on the Cabinet's decision of 13 June 2018 to change the North Eastern Council chair. Q147 supplies the award clue and asks for the enduring founder association, so its tag is Static. [NITI Aayog annual report](https://niti.gov.in/sites/default/files/2023-02/AnnualReport2019.pdf#page=40) · [Cabinet release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1535331&lang=2&reg=48)

| Regression | Final placement |
| --- | --- |
| Q73, sunrise order | Rotation and Time in all three GS views. Latitudes and longitudes is secondary because the solution uses the relative positions of the four cities and the Earth's rotation. |
| Q75, sanctuary order | Sanctuaries in all three GS views. Regional place mapping is secondary because the four named sites must also be ordered from south to north. |
| Q106, formula of gypsum | Common salts and hydrates in NDA GAT Science. Acids, bases and salts in CDS GK and CSE GS. |
| Q107, conservation of mass | Chemical combination and mole concept in NDA GAT Science. Laws of chemical combination in CDS GK and CSE GS. |
| Q116, railway zones | Road and rail networks in all three GS views. |
| Q122, magnetic induction | Magnetism in NDA GAT Science, CDS GK, and CSE GS. |
| Q143, water management index | Environmental reports and indices in all three GS views. |

Q106 and Q107 were absent from the previous PDF-backed thematic inventory. Q111's secondary motion placement in NDA Science and CDS GK reflects the independent need to find acceleration before applying the force component along the slope.

### Taxonomy calibration

The three boundaries below are part of `preparation-v1.16-thematic-boundaries`. The new leaves are Static.

| Leaf and scope | Includes | Exclusions and neighbouring boundaries | Two positive examples | Near miss |
| --- | --- | --- | --- | --- |
| Angiosperm fertilisation, CDS GK and CSE GS | Syngamy, triple fusion, and the formation or chromosome sets of the zygote and endosperm | Plant propagation covers methods of raising new plants. Human reproduction and general heredity have separate leaves. NDA Science already has Pollination and fertilisation. | NDA II 2018 Q87 asks for zygote and endosperm ploidy. NDA II 2023 Q69 asks what the two male gametes do. | Identifying stem cutting as a form of vegetative propagation. |
| Categories of Fundamental Rights, all three GS views | Distinguishing the groups of protections in Part III and recognising which proposed rights belong within them | Citizenship, constitutional remedies, and questions about one specific article or protection have more precise leaves. | NDA II 2018 Q123 distinguishes protected categories from a citizenship provision. NDA II 2021 Q60 tests which proposed right belongs outside Part III. | CSE 2020 GS I Q4 identifies the specific equality protection against untouchability. |
| Colonial resistance and early congresses, CDS GK PDF layout | British colonial taxation and reactions, the pre-independence congresses, and their participants and resolutions | Declaration and independence covers formal adoption of independence. NDA already has this exact leaf in both layouts. | NDA II 2018 Q127 dates the Stamp Act Congress. CDS I 2017 Q111 tests restrictions and measures preceding independence. | NDA I 2021 Q129 asks which congress adopted the Declaration of Independence. |

The CDS I 2017 booklet independently establishes that the Stamp Act and resistance in the American colonies belong in the CDS GK library. This placement remains outside the CSE thematic views. [UPSC CDS I 2017 GK, p. 40](https://www.upsc.gov.in/uploads/2026/07/general-knowledge-27.pdf#page=40)

The peer check found no already certified question that requires a move under these boundaries. Direct peers are queued with their own papers. They include NDA II 2023 Q69, NDA II 2021 Q60, NDA II 2014 Q144–145, and NDA II 2019 Q111. CDS I 2017 Q111 remains held in source staging for its full-paper review. [Peer boundary review](../content/audits/nda-2018-ii-gat-thematic-peer-review.json)

### Editorial caveats

- Q76 gives an environmental lapse rate of 6.4 °C/km. The usual rounded reference is about 6.5 °C/km. The reproduced paper keeps the printed number and official key. [NOAA reference](https://www.gfdl.noaa.gov/blog_held/19-radiative-convective-equilibrium/)
- Q111 says the ball rolls. The printed choices implement the simplified model that uses the component of gravity along the slope. The practice and PDF keep the original wording, figure, choices, and official letter.

## Verification and reproduction

The local full and compact endpoints match all 417 selected memberships in both layouts. The PDF layout changes from 312 to 417 selected memberships, with 247 additions and 142 removals. The legacy layout changes from 363 to 417, with 267 additions and 213 removals. All 21,398 unrelated PDF memberships match live Update #353, and all 23,112 unrelated legacy memberships match the clean before-state.

The production build passed, along with 123 thematic tests and 474 application tests. The grading replay checked all 600 answer choices and all 35 historical exclusions. The local desktop browser verified the 150-slot original roster, official key link, restored figures and PDF output. Touch Chromium and WebKit verified the five flagged questions from search through a new, source-filtered thematic test. WebKit also tested Q75's regional mapping link. Both touch browsers checked original-paper navigation, answer persistence, figure zoom and its focus return, the railway table, and the score after finishing. The rendered PDF contains 150 questions, 600 choices, 150 key entries and all four figures across 15 pages.

```sh
node scripts/build-nda-2018-ii-official-paper.mjs --check
node --import tsx scripts/build-nda-2018-ii-gat-thematic-release.mjs --check content/staging/nda-2018-ii-gat-thematic-review-a.json content/staging/nda-2018-ii-gat-thematic-review-b.json content/staging/nda-2018-ii-gat-thematic-adjudication.json
```

Add `--source-pdf` and `--archived-key-pdf` to recheck the original booklet and archived key bytes. [Browser regression](../tests/browser/nda-2018-ii.spec.ts) · [Compiler regression](../tests/nda-2018-ii-gat-thematic-release.test.mjs) · [Placement ledger](../content/thematic-placement-releases.json)
