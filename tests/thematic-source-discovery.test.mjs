import assert from 'node:assert/strict';
import test from 'node:test';
import discovery from '../content/audits/thematic-source-discovery-2013-2026.json' with {type:'json'};
import { thematicSourceSlots } from '../scripts/discover-thematic-sources.mjs';

test('the paper queue covers each agreed scope independently of the question bank', () => {
  const expected = thematicSourceSlots();
  assert.equal(expected.length, 180);
  assert.equal(new Set(expected.map(paper => paper.paperId)).size, expected.length);
  assert.deepEqual(discovery.papers.map(paper => paper.paperId), expected.map(paper => paper.paperId));
  assert.deepEqual(discovery.totals, { CSE:{expected:28,localCandidates:28}, CAPF:{expected:14,localCandidates:13},
    CDS:{expected:84,localCandidates:78}, NDA:{expected:54,localCandidates:45} });
  assert.deepEqual(expected.filter(paper => paper.exam === 'NDA' && paper.year === 2020).map(paper => paper.sitting), ['I+II', 'I+II']);
  assert.equal(discovery.status, 'discovery-only');
  assert.ok(discovery.papers.every(paper => !('questionSlots' in paper)));
});
