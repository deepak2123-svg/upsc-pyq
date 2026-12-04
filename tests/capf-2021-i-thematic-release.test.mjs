import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCapf2021ThematicRelease, capf2021SourceEvidence } from '../scripts/build-capf-2021-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2021SourceEvidence();
const clockLeaf = 'subtopic:csat:general-mental-ability:mental-ability:clocks-and-calendars';
const mountainsLeaf = 'subtopic:geography:world-geography:world-physical-features:mountains-and-plateaus';
const tributariesLeaf = 'subtopic:geography:indian-geography:drainage:river-tributaries';
const testMemberships = new Map([
  [19, ['cse-csat', clockLeaf, 'Recognising the reflected positions of the hands gives the original clock reading.']],
  [62, ['cse-gs', `pdf-gs:geography/world-geography/02/${mountainsLeaf}`, 'Identifying each named range requires its location on the world map.']],
  [100, ['cse-gs', `pdf-gs:geography/indian-geography/02/${tributariesLeaf}`, 'Matching each named tributary requires recall of its parent river.']],
]);

// These software fixtures exercise release gates and are never written to the question bank.
function packets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2021-i', reviewerId: `capf_2021_review_${suffix}`,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'Unassigned in the publisher test fixture.',
      }]));
      const membership = testMemberships.get(number);
      if (membership) {
        const [view, primaryLeafId, rationale] = membership;
        views[view] = { decision: 'approved', confidence: 'high', rationale, primaryLeafId };
      }
      return { number, questionId, sourceTextHash: expectedSourceTextHash, tag: 'Static', concept: 'Publisher regression fixture', views };
    }),
  }));
}

test('CAPF 2021 source proof binds 125 eligible printed slots and archived final answers', () => {
  const { expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), expectedQuestionNumbers.map(number => `capf-2021-i-${number}`));
  assert.ok(questionSlots.every(slot => slot.disposition === 'official-final'));
  for (const row of source.rows) {
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash', 'expectedSourceDocumentHash', 'expectedKeyDocumentHash']) {
      assert.match(row[field], /^[a-f0-9]{64}$/);
    }
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2021-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2021SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2021 source proof preserves the original clock image and matching-code labels', () => {
  assert.deepEqual(source.rows.filter(row => row.expectedFigureHash).map(row => row.number), [19]);
  const clock = source.rows[18];
  assert.equal(clock.expectedFigureHash, sha256Json(['/question-figures/capf-2021-i-q19-clock.png', null]));
  assert.equal(clock.expectedFigureAssetHash, 'f1e04b1cd44cdb2c5d888026089247811761f551aa995f282ad3ac25d946459a');
  assert.equal(clock.expectedOptionsHash, sha256Json({ A: '2:35', B: '3:45', C: '9:15', D: '9:25' }));
  assert.equal(source.rows[61].expectedOptionsHash, sha256Json({
    A: 'A B C D | 3 2 4 1', B: 'A B C D | 3 4 2 1', C: 'A B C D | 1 4 2 3', D: 'A B C D | 1 2 4 3',
  }));
  assert.equal(source.rows[99].expectedOptionsHash, sha256Json({
    A: 'A B C D | 1 3 2 4', B: 'A B C D | 1 2 3 4', C: 'A B C D | 4 3 2 1', D: 'A B C D | 4 2 3 1',
  }));
});

test('CAPF 2021 compiler rejects reused reviewer, missing source slot, and stale source hash', () => {
  const [first, second] = packets();
  assert.throws(() => buildCapf2021ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2021ThematicRelease(first, { ...second, rows: second.rows.slice(1) }), /Incomplete .* coverage/);
  second.rows[18].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCapf2021ThematicRelease(first, second), /Invalid source identity or hash.*Q19/);
});

test('CAPF 2021 compiles exact source hashes and both syllabus layouts for agreed placements', () => {
  const result = buildCapf2021ThematicRelease(...packets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.reviewedViewPairs, 125 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 125);
  for (const [number, [viewId, primaryLeafId]] of testMemberships) {
    const row = source.rows[number - 1];
    const selected = result.release.placements.find(placement => placement.questionId === row.questionId && placement.viewId === viewId);
    assert.equal(selected.primaryLeafId, primaryLeafId);
    assert.equal(selected.legacy.primaryLeafId, primaryLeafId.slice(primaryLeafId.lastIndexOf('/') + 1));
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(selected[field], row[field]);
  }
  assert.equal(result.evidence.normalized.pdf.questions[18].expectedFigureAssetHash, source.rows[18].expectedFigureAssetHash);
});
