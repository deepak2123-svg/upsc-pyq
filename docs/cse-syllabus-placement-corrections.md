# CSE Prelims placement corrections

Reviewed on 2 December 2026 against the supplied Syllabus-Decoded-UPSC.pdf. Pages 6–13 cover GS Paper I and pages 14–17 cover CSAT. The comparison used the tested concept, complete question and choices for flagged items, the published primary path and comparable items from other years.

The release updates the primary placement of 102 GS and 88 CSAT questions across the 2013–2026 papers. The GS corrections reuse existing syllabus headings and topics. The 33 finer GS leaves sit under those existing topics. CSAT adds 16 leaves within its existing sections, including Ranking and order, Mathematical operations, Partnership, Pipes and cisterns, Boats and streams, and Mixed graphs. Six proposed refinements kept their existing leaf after comparison. GS concepts that need a new checklist anchor remain in their existing reviewed placements.

- [GS decisions](../content/taxonomy/cse-gs-placement-corrections.json) record the prior public leaf, destination and rationale for each question.
- [CSAT decisions](../content/taxonomy/cse-csat-placement-corrections.json) record the prior placement and the source and options hashes. The paper builder applies the classification when generating current question labels, topic memberships and the paper review ledger. The original source signoff remains intact.
- GS and CSAT keep 1,391 and 1,112 scored questions respectively. All 2,520 printed slots retain their Series A positions. The 17 dropped or exam-rule excluded slots retain their existing full-paper and grading behaviour.
- New paper results, topic practice, search and Trends use the reviewed placement. Saved topic memberships still load after a question moves to a different subject.

## Release checks

- The production build and 372 automated tests passed using the preserved hash-matched source evidence. The five Chromium tests covered both 2026 papers and Trends.
- The placement checks launch every full paper, compare the 190 corrected labels with the current topic inventory and reopen a saved selection from a previous GS subject.
- Source content, scoring decisions, figure assets, practice PDF layout and original answer-key files have no changes in this release.
