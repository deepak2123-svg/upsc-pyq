# NDA II 2015 GAT release report

## Source and grading

The 27 September 2015 General Ability Test booklet is Series A, B-QGC-O-JBU. Its 32 pages contain 150 numbered questions and 600 choices. English appears on PDF pages 2–5 and the Part B English text on even PDF pages 6–28. The paper allows 150 minutes and carries 600 marks, with +4 for a correct response, −4/3 for an incorrect response and zero for a blank. Preparation groups contain 50 questions each in English, Science and General Studies. The source roster accounts for 125 new records at the original import and 25 reused canonical IDs, with zero unresolved slots or duplicate aliases. [Paper register](../content/audits/nda-2015-ii-paper-register.json)

Two visual passes checked the booklet. Two readings of the UPSC Series A final key agreed on all 150 accepted letters. The key lists 150 scored questions and zero withdrawals. The booklet SHA-256 is `80a9dea947218c693dbb82d7381af4f9f3d971cccf2ca340a5f2b81c89309583`. The key SHA-256 is `f2983a8fe3109d00a8602fa69ade4dc82a6dfccbc5e978328ef53931097761c6`. [Preserved final key](../public/papers/nda-2015-ii-gat/official-final-key.pdf) · [Archive record](http://www.ndl.gov.in/cd_document/upsc_nda_na/upsc-nda-na/ii_2015_gat_anskey)

The previous import put 31 English prompts in the wrong source slots between Q11 and Q41. For 22 of those slots, the official letter for the displayed prompt differed from the letter the app used. The repair restores the printed order and its official grading, six shared English direction blocks, source underlining and negation emphasis, and missing signs and formulae. Q75’s graph and Q99’s vector diagram are restored from the scanned original. [Restoration ledger](../content/audits/nda-2015-ii-source-restoration.json) · [Q75 figure](../public/question-figures/nda-2015-ii-gat-q75.png) · [Q99 figure](../public/question-figures/nda-2015-ii-gat-q99.png)

Forty material content revisions have historical grading safeguards. Saved attempts retain the questions and choices the learner saw. If a saved attempt is regraded, an answer to an affected earlier rendition is excluded from that score. Fresh attempts use the repaired prompts and official key. [Original-paper policy](../content/nda-2015-ii-official-review-policy.json)

## Thematic coverage

Two blind reviewers independently assessed all 150 questions against the same nine preparation views. The release accepted 1,256 of 1,350 view decisions by agreement and adjudicated the remaining 94. All 150 timeliness tags agreed. The resulting set has 403 primary and three additional placements, with equivalent placements in the PDF-backed and legacy layouts. All memberships retain NDA 2015 II GAT as the source.

| Preparation view | Questions | Additional placements |
| --- | ---: | ---: |
| NDA GAT English | 50 | 1 |
| NDA GAT GS | 52 | 0 |
| NDA GAT Science | 50 | 1 |
| NDA Mathematics | 1 | 0 |
| CDS English | 50 | 1 |
| CDS General Knowledge | 100 | 0 |
| CDS Elementary Mathematics | 1 | 0 |
| CSE GS Paper I | 98 | 0 |
| CSE CSAT | 1 | 0 |

Source scope totals are 98 Prelims, 52 defence-only and zero original-paper-only. Timeliness totals are 143 Static and seven Event-based. The adjudication records the actual period or date where the evidence establishes it. Q123 asks for India’s largest export destination by share with no reporting period. The Economic Survey corroborates the answer across the periods it reports. The question’s period remains unspecified. [Economic Survey 2014–15, Table 4.2](https://www.indiabudget.gov.in/budget2015-2016/es2014-15/echapvol2-04.pdf#page=7)

Q137 moves from Parliamentary sessions to **History → Medieval India → Sources and Chronology → Foreign accounts** in NDA GAT GS, CDS General Knowledge and CSE GS Paper I. It tests what medieval travellers recorded about India. The Series A key remains D. [Placement release](../content/thematic-placement-releases.json)

### Taxonomy calibration

These Static boundaries apply in `preparation-v1.13-thematic-boundaries`. Shared GS means NDA GAT GS, CDS General Knowledge and CSE GS Paper I. Shared Science means the General Science branches of CDS General Knowledge and CSE GS Paper I.

| Leaf and target | Includes | Adjacent boundary | Two positive examples | Near miss |
| --- | --- | --- | --- | --- |
| Laws of chemical combination, Shared Science | Conservation of mass, definite proportions and multiple proportions in chemical combination | Atomic and molecular structure covers particles and bonding | Fixed nitrogen-to-hydrogen mass ratio across ammonia samples (Q69), the small integer ratio of oxygen masses when comparing CO and CO₂ at fixed carbon mass | Counting protons to identify an element |
| Protected area types and sites, Shared GS | Recognizing protected-area designations and comparing representative sites across types | The individual conservation leaves cover a single designation. Regional mapping covers spatial location. | Matching national parks, sanctuaries, tiger reserves and biosphere reserves to sites (Q77), distinguishing a national park from a biosphere reserve by its designation | Ordering sanctuaries by latitude |
| Alkali metals and their uses, NDA Science and Shared Science | Group 1 metal applications and the biological roles of their ions | Periodic trends cover systematic changes across elements. Metallurgy covers extraction and refining. | Lithium in batteries (Q107), cesium in atomic clocks (Q107) | Explaining the variation in group 1 reactivity |
| Element names and symbols, Shared Science | Identifying elements by standard chemical names and symbols | Atomic structure covers particles and arrangement. Chemical formulae cover combinations of elements. | Matching tungsten with W (Q112), matching sodium with Na | Determining the formula of sodium carbonate |
| Company residents, Shared GS | The office, role and powers of British Residents at Indian courts under indirect rule | Company government covers administration of directly ruled territory. Subsidiary Alliance covers the treaty and its operation. | Identifying the Resident as the Governor-General’s representative (Q133), identifying Company Residents’ political or commercial role after Buxar | Identifying statutory powers of the Governor-General in directly ruled territory |
| Faraizi movement, Shared GS | Origins, leaders and religious doctrine of the movement | Peasant movements covers tenancy demands and agrarian confrontation | Identifying Haji Shariatullah as the originator (Q143), recognizing the emphasis on duties associated with farz | Explaining resistance to zamindari exactions under Dudu Miyan |
| British paramountcy and princely states, Shared GS | Constitutional relationships between the British paramount power and the princes, including related committees and consultative bodies | Company residents covers the individual office. Independence and Integration covers postcolonial accession. | Identifying Butler as chair of the Indian States Committee (Q144), identifying the Chamber of Princes as a forum for Crown relations | Identifying the Simon Commission’s role in constitutional reform of British provinces |
| Athletes and sporting disciplines, NDA GAT GS and CDS General Knowledge | Stable associations between athletes and their sports or disciplines | Competition and event leaves cover a particular edition, result or record | Matching Vikas Gowda with discus (Q149), matching Neeraj Chopra with javelin | Identifying the host of the 2015 Federation Cup |

Protected Areas and Company residents reuse the existing PDF-backed leaves and gain legacy counterparts. Sports history now serves both defence GS views. [Taxonomy definitions](../lib/preparation-thematic-refinements.ts) · [NCERT on Company Residents](https://www.ncert.nic.in/textbook/pdf/hess202.pdf#page=7) · [Banglapedia on the Faraizi movement](https://en.banglapedia.org/index.php?title=Faraizi_Movement) · [British Library on Crown relations with Indian states](https://searcharchives.bl.uk/catalog/040-000214458) · [World Athletics on Vikas Gowda](https://worldathletics.org/athletes/india/vikas-gowda-14197977) · [World Athletics on Neeraj Chopra](https://worldathletics.org/athletes/_/14549089)

### Editorial caveats

- **Q39, keyed D.** The printed completion yields “comprises mainly of”. The source wording and key are preserved.
- **Q119, keyed C.** Option A describes velocity as the same at every point. The steady-flow definition concerns velocity at each fixed point remaining constant over time.
- **Q144, keyed C.** The prompt gives 1928. The statutory commission’s survey records the Indian States Committee’s appointment in December 1927 and its report in 1929. The report bears the 1928–29 title. The chair remains Sir Harcourt Butler. [Indian Statutory Commission survey](https://www.nottingham.ac.uk/research/groups/conferencing-the-international/documents/official-documents/pre-conference/report-of-the-indian-statutory-commission.-volume-i-survey.pdf#page=109) · [Committee report](https://commons.wikimedia.org/wiki/File:Report_of_the_Indian_States_Committee,_1928-29.pdf)
- **Q148, keyed B.** The United Nations retrospective lists the keyed UN70 and peacekeeping anniversary wording for the 29 May 2015 observance. The contemporary event page also uses “Together for Peace” for the campaign. [UN retrospective theme list](https://www.un.org/en/observances/peacekeepers-day/resources) · [UN event archive](https://www.un.org/en/events/peacekeepersday/2015/index.shtml)

## Verification and reproduction

The local source test checked all 150 numbered slots, all 600 grading choices, answer-free snapshots and the 40 historical exclusions. The 15-page PDF contains both restored figures, Q105’s formula choices, all 150 answer-key entries, the six original English instruction blocks and 44 references back to those blocks. Chromium and phone-sized WebKit verified the search-to-practice path for Q137. The thematic compiler validated the full set of signed decisions with zero unresolved placements.

The full and compact inventories matched all 406 question-to-leaf memberships in both layouts. In the PDF-backed layout, this paper adds 301 memberships and removes 209. All 21,185 memberships outside the selected paper matched the update #349 baseline.

The production build and 573 automated checks passed locally. The paper detail and paper-bank launchers both use the reviewed GAT categories. The browser checks also cover the four original section choices and the timed 50-question Science section. In a replay of all 150 historical responses, the 110 unchanged questions scored normally and the 40 materially revised questions were excluded from the score. The submitted choices were preserved.

[Source audit](../content/audits/nda-2015-ii-review.json) · [Independent review A](../content/staging/nda-2015-ii-gat-thematic-review-a.json) · [Independent review B](../content/staging/nda-2015-ii-gat-thematic-review-b.json) · [Adjudications](../content/staging/nda-2015-ii-gat-thematic-adjudication.json) · [Source tests](../tests/nda-2015-ii-import.test.mjs) · [Browser tests](../tests/browser/nda-2015-ii-gat.spec.ts)

```sh
node scripts/build-nda-2015-ii-official-paper.mjs --check
node --import tsx scripts/build-nda-2015-ii-gat-thematic-release.mjs --check content/staging/nda-2015-ii-gat-thematic-review-a.json content/staging/nda-2015-ii-gat-thematic-review-b.json content/staging/nda-2015-ii-gat-thematic-adjudication.json
```

Add `--source-pdf` with the registered Series A scan path to check the booklet bytes during thematic verification.
