import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCapf2023ThematicRelease, capf2023SourceEvidence } from '../scripts/build-capf-2023-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2023SourceEvidence();
const withdrawals = [70, 102, 111];
const q95Leaf = 'pdf-gs:environment/topics/09/subtopic:environment:environmental-governance:international-framework:pollution-agreements';

test('CAPF 2023 source proof covers all slots, the three drops and the archived key', () => {
  const { expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.equal(new Set(source.rows.map(row => row.questionId)).size, 125);
  assert.equal(questionSlots.filter(slot => slot.disposition === 'official-final').length, 122);
  assert.deepEqual(questionSlots.filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number), withdrawals);
  for (const number of withdrawals) {
    const slot = questionSlots[number - 1];
    assert.equal(slot.expectedAnswerHash, sha256Json([]));
    assert.match(slot.expectedOptionsHash, /^[a-f0-9]{64}$/);
    assert.match(slot.expectedSourceTextHash, /^[a-f0-9]{64}$/);
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2023-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2023SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2023 source proof binds the shared vowel table and both Q95 content versions', () => {
  const table = source.rows.filter(row => row.expectedSharedContextHash);
  assert.deepEqual(table.map(row => row.number), [78, 79, 80]);
  assert.equal(new Set(table.map(row => row.expectedSharedContextHash)).size, 1);
  const q95 = source.rows[94];
  assert.equal(q95.expectedContentRevision, 1);
  assert.notEqual(q95.expectedSourceTextHash, q95.previousSourceTextHash);
  assert.equal(q95.expectedOptionsHash, sha256Json({
    A: 'A B C D | 1 4 3 2', B: 'A B C D | 1 3 4 2', C: 'A B C D | 2 4 3 1', D: 'A B C D | 2 3 4 1',
  }));
  assert.equal(q95.previousOptionsHash, sha256Json({ A: '4 1 3 2', B: '1 3 4 2', C: '4 2 3 1', D: '2 3 4 1' }));
  assert.equal(q95.expectedAnswerHash, sha256Json(['D']));
});

// These isolated decisions exercise the publisher without supplying or altering release evidence.
function packets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2023-i', reviewerId: `capf_2023_review_${suffix}`,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (withdrawals.includes(number)) {
        return { ...identity, disposition: 'withdrawn', rationale: `Archived Series A final key marks Q${number} X.` };
      }
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'Out of scope for this scoped software fixture.',
      }]));
      if (number === 95) views['cse-gs'] = { decision: 'approved', confidence: 'high', primaryLeafId: q95Leaf,
        rationale: 'Matches the names of international pollution agreements to the hazards or trades that each governs.' };
      return { ...identity, tag: 'Static', concept: 'Publisher regression fixture', views };
    }),
  }));
}

test('CAPF 2023 release gate refuses dropped placements and stale review hashes', () => {
  const [first, second] = packets();
  assert.throws(() => buildCapf2023ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /independent identity/);
  for (const number of withdrawals) {
    const row = second.rows[number - 1];
    row.views = { 'cse-gs': second.rows[94].views['cse-gs'] };
    assert.throws(() => buildCapf2023ThematicRelease(first, second), new RegExp(`explicit withdrawal with rationale and no placements for Q${number}`));
    delete row.views;
  }
  second.rows[94].sourceTextHash = source.rows[94].previousSourceTextHash;
  assert.throws(() => buildCapf2023ThematicRelease(first, second), /Invalid source identity or hash.*Q95/);
});

test('CAPF 2023 release compiler carries Q95 current hashes across both syllabus layouts', () => {
  const result = buildCapf2023ThematicRelease(...packets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.sourceSlots, 125);
  assert.equal(result.report.withdrawnSlots, 3);
  assert.equal(result.report.reviewedViewPairs, 122 * THEMATIC_TARGETS.length);
  const q95 = result.release.placements.find(row => row.questionId === 'capf-2023-i-95' && row.viewId === 'cse-gs');
  assert.equal(q95.primaryLeafId, q95Leaf);
  assert.equal(q95.legacy.primaryLeafId, 'subtopic:environment:environmental-governance:international-framework:pollution-agreements');
  for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) {
    assert.equal(q95[field], source.rows[94][field]);
  }
  assert.ok(result.release.placements.every(row => !withdrawals.some(number => row.questionId === `capf-2023-i-${number}`)));
});
