# CAPF 2016 Paper I

The Series A booklet B-ABNG-P-HBJ contains 125 questions. The English instructions specify 120 minutes, 250 printed marks and a one-third penalty for a wrong answer. The supplied booklet matches the public scan byte for byte. Its English questions run across even PDF pages 2–44.

The final key scores 123 questions and marks Q92 and Q108 as dropped. Both remain visible in full-paper practice, results and the PDF. The practice maximum is 246 marks. Trends counts only scored questions.

The former UPSC key URL returned 404. The Internet Archive capture from 16 May 2017 contains the UPSC key without the mirror watermark. Its 125 Series A cells agree with the supplied mirror after separate row-wise and column-wise visual passes. The release serves the captured UPSC key. [Archived UPSC key](https://web.archive.org/web/20170516174605id_/http://www.upsc.gov.in:80/sites/default/files/AnsKey_CAPFACs_Exam_20160001.pdf) · [Original bilingual booklet](https://cdn.10yearsquestionpaper.com/file/capf-ac/general-ability-and-intelligence/capf-ac-capf-ac-2016-question-paper.pdf)

The original import assigned a native CAPF topic to all 125 source occurrences. The bank contained no prior CAPF 2016 source records or source-correction aliases. Q1, Q14 and Q55 retain the original answer figures. Q56 retains the five-column data interpretation table with its blanks.

## Cross-exam thematic review

Two independent blind reviews evaluated all 123 scored questions in each of the nine preparation views. The reviewers agreed on 1,027 of 1,107 placement decisions across both syllabus layouts (92.77%). The release accepted 990 view decisions directly and adjudicated 117 (10.57%). Adjudication settled two disagreements over Static or Event-based tags and confirmed four agreed tags while adding source evidence. The final scope covers 117 Prelims and six defence-only questions, with 102 Static and 21 Event-based tags. Q92 and Q108 remain available in the original paper.

| Preparation view | Earlier memberships | Reviewed memberships | Unique questions |
| --- | ---: | ---: | ---: |
| NDA Mathematics | 0 | 10 | 10 |
| NDA GAT General Studies | 0 | 81 | 81 |
| NDA GAT Science | 0 | 23 | 23 |
| NDA GAT English | 0 | 0 | 0 |
| CDS Elementary Mathematics | 0 | 10 | 9 |
| CDS General Knowledge | 0 | 103 | 103 |
| CDS English | 0 | 0 | 0 |
| CSE GS Paper I | 0 | 97 | 97 |
| CSE CSAT | 0 | 21 | 20 |
| All views | 0 | 345 | 123 across views |

Q57 enters NDA Mathematics under Sample spaces and events, alongside its CSE CSAT Probability placement. NDA Mathematics includes 76 distinct CAPF questions after this release. Q16 has an additional Ratio and proportion placement in CDS Mathematics and CSE CSAT because extrapolating the sample is a separate step after reading the Venn diagram. Q111 and Q113 belong in defence World History. [Taxonomy calibration](capf-2016-i-thematic-boundaries.md)

The archived final key continues to govern scoring. Q21 uses the booklet's broad rock-system names, and the Aravalli region's Archean basement and younger Aravalli Supergroup have different age ranges. Q79's Paris Agreement threshold concerns the deposit of instruments. Q82's key uses option C, while the parliamentary record distinguishes the multiparty elected membership from attendance in the opening sittings. Q93's key uses Madras, while the Ministry of Defence's later table gives earlier dates for Punjab and Kumaon under its lineage conventions. Q124 concerns the Aliso Canyon methane leak that began in October 2015 and was permanently sealed in February 2016. Fourteen original bold-italic highlights on negation words remain plain in the existing question display. The wording is present. [Aravalli craton review](https://insa.nic.in/writereaddata/UpLoadedFiles/PINSA/PINSA_2020_Art20.pdf#page=3) · [Paris Agreement, Article 21](https://unfccc.int/sites/default/files/parisagreement_publication.pdf#page=24) · [Parliamentary membership table](https://eparlib.sansad.in/bitstream/123456789/763155/1/jpi_September_1998.pdf#page=74) · [Ministry of Defence regiment chronology](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1780094&lang=2&reg=3) · [California environmental health agency](https://oehha.ca.gov/air/general-info/aliso-canyon-underground-storage-field-los-angeles-county)

Run `node --import tsx scripts/build-capf-2016-i-thematic-release.mjs --check content/staging/capf-2016-i-thematic-review-a.json content/staging/capf-2016-i-thematic-review-b.json content/staging/capf-2016-i-thematic-adjudication.json` to reproduce the ledger for both layouts. Pass `--source-pdf` and the original Series A booklet path to recheck the source PDF hash. [Review A](../content/staging/capf-2016-i-thematic-review-a.json) · [Review B](../content/staging/capf-2016-i-thematic-review-b.json) · [Adjudication](../content/staging/capf-2016-i-thematic-adjudication.json)

The production build and all 556 automated tests passed. The built inventory checks found all 345 reviewed memberships in both layouts. Compared with production update #345, the PDF-layout inventory grows from 21,315 to 21,660 memberships. Chromium and WebKit passed the phone-sized search-to-practice check for Q57. The custom-test check found Q57 by CAPF source, 2016 exam year and the NDA Mathematics leaf. The original-paper checks covered all 625 grading cases, 19 figure assets and the archived key PDF. All 14 original export pages matched the baseline as rendered at 90 dpi.
