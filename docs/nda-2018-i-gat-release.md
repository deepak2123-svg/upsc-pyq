# NDA I 2018 GAT release report

## Source and grading

The 22 April 2018 General Ability Test booklet is Series A, SRCY-U-ADN. Its 48 pages contain 150 numbered questions and 600 choices. Part A English appears on PDF pages 2–9. Part B English appears on odd PDF pages 11–43. The paper allows 150 minutes and carries 600 marks, with +4 for a correct response, −4/3 for an incorrect response, and zero for a blank. The app’s original-paper preparation sections offer English (50), Science (44), and General Studies (56). The source roster accounts for 128 records added at the original import and 22 reused canonical IDs. [UPSC booklet](https://www.upsc.gov.in/uploads/2026/07/general-ability-test-15.pdf) · [Paper register](../content/audits/nda-2018-i-paper-register.json)

Two visual passes checked the whole booklet. Both key readings agree on all 150 official letters. The final key scores all 150 questions. The booklet SHA-256 is `658d6dbc2f4c7d11e09c2f68cced9fba06a4d65a8bbc6a691313561113053198`. The archived UPSC key SHA-256 is `72eae7f3a28fecbf2a1ed9d7dc9b958abcc31412e1a527fa6df46b7410c06e6a`. The site's preserved one-page key and the full archived key contain the same Series A page image. [Archived UPSC key](https://web.archive.org/web/20210508104805id_/https://www.upsc.gov.in/sites/default/files/AnsKey-GAT-NDA-I-2018.pdf) · [Preserved Series A key](../public/papers/nda-2018-i-gat/official-final-key.pdf)

The previous import displayed printed Q11–Q30 in slots Q1–Q20. It omitted printed Q1–Q10. Seventeen shifted slots applied a different grade letter from the official letter for the displayed prompt. The restoration puts prompts and choices back in printed order, keeps the official answers in their printed slots, and restores the English directions, underlining, and passage text. It also restores the option sequence in Q32, the blank and choice wording in Q49, the distinct science options in Q70 and Q86, and the paired table in Q134. The source audit found no required figures. [Restoration ledger](../content/audits/nda-2018-i-source-restoration.json) · [Source audit](../content/audits/nda-2018-i-review.json)

Saved attempts retain the original displayed content and submitted choices. A regrade of a saved attempt excludes any response to one of the 25 materially different versions. Fresh attempts score all 150 using the restored prompts and official key. [Original-paper review policy](../content/nda-2018-i-official-review-policy.json) · [Grading checks](../tests/nda-2018-i-import.test.mjs)

The public paper page returned HTTP 500 before this change. The revised original-paper launcher takes its membership from the complete source roster. A thematic placement can affect study badges and library membership. Original-paper eligibility follows the verified source question and key.

## Thematic coverage

Two independent blind reviewers completed all 150 questions across nine preparation views. Their decisions and leaves agreed for 1,276 of 1,350 pairs (94.52%). The publisher flagged 123 pairs for disagreement, confidence, or a taxonomy boundary. The adjudicators also reopened the six Q133 and Q135 placements. The approved set contains 411 primary and six additional memberships, with zero unresolved pairs. All memberships retain NDA I 2018 GAT as the original paper. [Review A](../content/staging/nda-2018-i-gat-thematic-review-a.json) · [Review B](../content/staging/nda-2018-i-gat-thematic-review-b.json) · [Adjudications](../content/staging/nda-2018-i-gat-thematic-adjudication.json)

| Preparation view | Primary | Additional |
| --- | ---: | ---: |
| NDA GAT English | 50 | 0 |
| NDA GAT GS | 52 | 2 |
| NDA GAT Science | 50 | 0 |
| NDA Mathematics | 1 | 0 |
| CDS English | 50 | 0 |
| CDS General Knowledge | 100 | 2 |
| CDS Elementary Mathematics | 1 | 0 |
| CSE GS Paper I | 95 | 2 |
| CSE CSAT | 12 | 0 |

Source scopes total 105 Prelims, 45 defence-only, and zero original-paper-only. The reviewers agreed on all 150 timeliness tags. The totals are 141 Static and nine Event-based. Where the records establish an actual date or period, the publication records it separately from the paper year.

| Regression | Approved placement |
| --- | --- |
| Q54, vertical intercept of a velocity–time graph | NDA Maths → Slope and equations of lines. CDS Maths → Linear equations. CSE CSAT → Straight-line graphs and intercepts. The supplied equation and axes make the graph-reading skill independently applicable. |
| Q95, road research institute | Road infrastructure agencies in all three GS views. This was the previously omitted question that made the original-paper route depend on an incomplete thematic selection. |
| Q115, iron and steel centres | Indian Geography → Industrial location in all three GS views. |
| Q122, Olympe de Gouges | Defence World History → Enlightenment political thought in NDA GS and CDS GK. |
| Q133, historical biographies | History → Medieval India → Literary sources as primary in all three GS views. Ancient literary sources is secondary because the question independently requires distinguishing early chronicles and biography. |
| Q134, travellers and countries | Medieval India → Foreign accounts in all three GS views. |
| Q135, Agnikula Rajputs | Medieval India → Regional kingdoms → Rajput states in all three GS views. |

The eight questions that previously appeared in none of the live thematic views are Q95, Q101, Q103, Q104, Q107, Q108, Q118, and Q120. The reviewed release places them under the solving concepts of road infrastructure agencies, heat capacity, lens optics, magnetism, alkali metals, the photoelectric effect, physical units, and heat capacity respectively. Q77 is the other question with an additional placement because answering both statements requires knowledge of the equatorial low-pressure belt and of Chinook as a local wind. [Placement ledger](../content/thematic-placement-releases.json)

### Taxonomy calibration

The Static additions and equivalent branches below apply to `preparation-v1.14-thematic-boundaries`. Previously signed papers retain their original memberships.

| Leaf or branch | Includes | Exclusions and neighbouring boundaries | Two positives | Near miss |
| --- | --- | --- | --- | --- |
| Straight-line graphs and intercepts, CSE CSAT | Reading slope and intercept from a supplied linear graph, axes or equation | Covers one linear relationship. Systems of equations and data-sufficiency judgements have their own leaves. | Reading initial velocity from the vertical intercept in Q54. Identifying a cab's base fare from its linear fare equation. | Finding the intersection of two equations. |
| Equilibrium and stability, NDA Science and shared General Science | Force and torque balance and the body's response to a small disturbance | Kinematics describes motion. Torque and angular momentum cover turning quantities or conservation. Chemical equilibrium has its own scope. | A ball perched on a rod in Q81. A marble displaced slightly from the bottom of a bowl. | Computing the torque produced by a wrench. |
| Food chains and webs, NDA Science | Producer and consumer links, valid feeding sequences and connected food chains | Individual diets and digestion concern what happens within one organism. The General Studies views already have the corresponding Environment leaf. | Grass, goat and human in Q91. Algae, zooplankton and fish in an aquatic chain. | Choosing the constituents of a balanced diet. |
| Three World History leaves, NDA GS and CDS GK | Origins and historical usage of the Industrial Revolution term. Early industrial machinery and inventors. French Revolutionary political writing and concepts of citizenship. | Industrial conditions cover economic causes. Physics covers how a machine works. Revolutionary Government and the Terror covers institutions and actions. | Q121 and Blanqui's French usage. Q123 and Newcomen's atmospheric engine. Q122 and Rousseau's Social Contract in CDS II 2017 Q41. | Calculating a heat engine's efficiency or dating the French National Convention. |
| Literary sources, Medieval India | Medieval accounts, chronicles and biographies used as historical evidence | Foreign accounts covers travellers' testimony. Historical studies covers subsequent scholarship. Earlier texts go under Ancient literary sources where independently tested. | Bilhana's Vikramankadevacharita. Jayanka's Prithvirajavijaya. | Identifying Ibn Battuta's travel account. |
| Mughal manuscripts, corresponding legacy leaf | The creation, content and provenance of a Mughal manuscript | Painting covers the style of illustrations. Persian and Urdu covers language and literature more broadly. | The Padshahnama's provenance in Q125. Identifying Abu'l Fazl's Akbarnama as the illustrated imperial chronicle of Akbar. | Identifying the painter of a loose Mughal miniature. |
| Mughal court customs, corresponding legacy leaf | Ceremonial rewards, gestures and customs of the Mughal court | The mansabdari and jagirdari leaf covers ranks and revenue assignments. | Recognizing the khilat robe of honour in Q126. Identifying sijda as a form of courtly salutation. | Calculating a mansabdar's required cavalry. |
| Indian pageant winners, NDA GS and CDS GK | Durable associations between past Indian titleholders and their pageants | A specific new award ceremony belongs to Current Events. Public civilian honours and sports awards are separate. | Associating Reita Faria with Miss World. Associating Sushmita Sen with Miss Universe. | Identifying the host city of a particular awards ceremony. |
| India–US defence cooperation, shared GS | The participants and stable roles of bilateral defence dialogue and frameworks | Dates or outcomes of recent meetings belong to Current Events. Platform facts and named exercise editions have separate leaves. | Identifying the DTTI partner in Q145. Identifying the participants in the bilateral Defence Policy Group. | Identifying who took part in the July 2017 edition of Malabar. |

The CDS booklets establish that French Revolution and industrial history belong in this defence practice branch. CSE GS retains its separate India-focused history scope. [UPSC CDS II 2017 Q40–41](https://upsc.gov.in/uploads/2026/07/general-knowledge-26.pdf#page=15) · [UPSC CDS I 2024 Q81](https://www.upsc.gov.in/uploads/2026/07/general-knowledge-6-1.pdf#page=33) · [French National Assembly on de Gouges](https://www.assemblee-nationale.fr/dyn/histoire-et-patrimoine/revolution-francaise/declaration-des-droits-de-la-femme-et-de-la-citoyenne-olympe-de-gouges)

The event adjudications record the actual trigger, including Aadi Mahotsav in November 2017, the Rohtang Tunnel construction period, Italy's 2017 qualifying elimination, and the November 2017 ICJ election. Q145 asks for the participants in an enduring framework and is Static. [Aadi Mahotsav Ministry release](https://www.pib.gov.in/newsite/PrintRelease.aspx?lang=2&reg=48&relid=174011) · [Rohtang Tunnel foundation notice](https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=62872) · [FIFA match record](https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/sweden-stun-italy-to-book-world-cup-return-2919904) · [UN voting record](https://digitallibrary.un.org/record/1468040/files/A_72_PV-57-EN.pdf#page=2) · [MEA bilateral brief](https://www.mea.gov.in/Portal/ForeignRelation/Ind-US-Brief.pdf#page=5)

### Editorial caveats

- **Q33, keyed A.** The natural sequence S P Q R is absent from the printed choices. The reproduction keeps the printed choices and official letter.
- **Q121, keyed C.** Toynbee's lectures helped establish the English historical use of the term. Cambridge documents earlier English usage by J. S. Mill. [Cambridge historical account](https://assets.cambridge.org/97805214/09407/excerpt/9780521409407_excerpt.pdf#page=3)
- **Q125, keyed C.** The Royal Collection's catalogue dates the presentation to June 1799. Its background article describes the earlier acquisition and gifting process in 1798. Both name Saadat Ali Khan, Nawab of Awadh. [Catalogue entry](https://www.rct.uk/collection/1005025.a/text-block-of-the-padshahnama-manuscript) · [Royal Collection history](https://www.rct.uk/articles/the-padshahnamah-in-the-royal-library)
- **Q127, keyed C.** The booklet gives 1866. The Publications Division biography dates Pandit's widow-remarriage society to 1865. The printed year and official letter are reproduced. [Biographical account](https://ignca.gov.in/Asi_data/15355.pdf#page=81)
- **Q142, keyed D.** The 2017 milestone concerned Shubhangi Swaroop entering the naval pilot stream. The Navy separately records Lt Shivangi as the first to qualify operationally as a naval pilot in 2019. [2017 academy release](https://www.pib.gov.in/newsite/PrintRelease.aspx?lang=2&reg=48&relid=173721) · [2020 Navy release](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1666852&lang=2&reg=48)

## Verification and reproduction

The release's 417 memberships match both the full and compact API inventories in all nine views. In the PDF-backed catalogue, the selected paper's membership changes from 278 to 417, with 262 additions and 123 removals. Its 21,313 unrelated memberships match the live update #350 baseline exactly. In the legacy layout, the selected paper changes from 363 to 417, with 283 additions and 229 removals. Its 23,122 unrelated memberships match the local before-state.

The built preview opened the original paper and all three section options. The grade replay checked all 600 answer choices and the 25 material-match exclusions for older snapshots. The five Chromium browser checks passed. Touch Chromium and touch WebKit verified question navigation, timer, reloaded responses, the Q134 table and focus return. Both browsers opened Q133 through search and created a fresh Medieval Literary sources session.

The 15-page PDF was inspected visually and compared against the restored source. It contains all 150 ordered questions, 600 choices and 150 official key entries, with eight complete shared blocks and 42 references to those blocks. The sequence labels keep their printed colons. The error-spotting items display “No error.” as choice D.

The production build passed. All 111 thematic tests and 471 runtime tests in the project suites passed. The independent compiler check reproduced the signed release from the stored review files and the original booklet and key bytes.

```sh
node scripts/build-nda-2018-i-official-paper.mjs --check
node --import tsx scripts/build-nda-2018-i-gat-thematic-release.mjs --check content/staging/nda-2018-i-gat-thematic-review-a.json content/staging/nda-2018-i-gat-thematic-review-b.json content/staging/nda-2018-i-gat-thematic-adjudication.json
```

Add `--source-pdf` and `--archived-key-pdf` to the compiler invocation to verify the exact original booklet and archived key bytes. [Browser regression](../tests/browser/nda-2018-i.spec.ts) · [Compiler regression](../tests/nda-2018-i-gat-thematic-release.test.mjs)
