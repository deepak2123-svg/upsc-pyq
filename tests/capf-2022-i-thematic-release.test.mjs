import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCapf2022ThematicRelease, capf2022SourceEvidence } from '../scripts/build-capf-2022-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2022SourceEvidence();
const csatProbability = 'subtopic:csat:basic-numeracy:applied-arithmetic:probability';
const ndaSampleSpace = 'subtopic:nda-mathematics:nda-mathematics:probability-and-probability-distribution:sample-spaces-and-events';
const q43Leaves = { 'cse-csat': csatProbability, 'nda-maths': ndaSampleSpace };
const fixtureNoFit = () => ({ decision: 'no-fit', confidence: 'high', rationale: 'Unassigned in the publisher test fixture.' });

// Scoped software fixtures exercise the gates without producing editorial evidence or writing a release.
function packets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2022-i', reviewerId: `capf_2022_review_${suffix}`,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (number === 40) return { ...identity, disposition: 'withdrawn', rationale: 'Archived Series A final key marks Q40 X.' };
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, fixtureNoFit()]));
      if (number === 43) for (const [view, primaryLeafId] of Object.entries(q43Leaves)) {
        views[view] = { decision: 'approved', confidence: 'high', primaryLeafId,
          rationale: 'Count the outcomes with exactly two heads among the equally likely ordered outcomes of three coin tosses.' };
      }
      return { ...identity, tag: 'Static', concept: 'Publisher regression fixture', views };
    }),
  }));
}

test('CAPF 2022 source proof binds every printed slot to the two archived key transcriptions', () => {
  const { expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.equal(new Set(source.rows.map(row => row.questionId)).size, 125);
  assert.equal(questionSlots.filter(slot => slot.disposition === 'official-final').length, 124);
  const withdrawn = questionSlots.filter(slot => slot.disposition === 'withdrawn');
  assert.deepEqual(withdrawn.map(slot => slot.number), [40]);
  assert.equal(withdrawn[0].expectedAnswerHash, sha256Json([]));
  for (const row of source.rows) {
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash', 'expectedSourceDocumentHash', 'expectedKeyDocumentHash']) {
      assert.match(row[field], /^[a-f0-9]{64}$/);
    }
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2022-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2022SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2022 source proof keeps historical IDs and snapshots separate from reused source numbers', () => {
  for (const [historical, printed, answer] of [[21, 96, 'C'], [62, 112, 'C'], [66, 116, 'B']]) {
    const current = source.rows[printed - 1];
    assert.equal(current.questionId, `capf-2022-i-${historical}`);
    assert.equal(current.previousPrintedNumber, historical);
    assert.equal(current.expectedContentRevision, 0);
    assert.equal(current.expectedAnswerHash, sha256Json([answer]));
    assert.match(current.previousSourceTextHash, /^[a-f0-9]{64}$/);
    assert.match(current.previousOptionsHash, /^[a-f0-9]{64}$/);
    assert.equal(source.rows[historical - 1].questionId, `capf-2022-i-original-${historical}`);
  }
  assert.notEqual(source.rows[95].expectedSourceTextHash, source.rows[95].previousSourceTextHash);
  assert.notEqual(source.rows[95].expectedOptionsHash, source.rows[95].previousOptionsHash);
});

test('CAPF 2022 requires complete distinct blind reviews and an explicit withdrawal record', () => {
  const [first, second] = packets();
  assert.throws(() => buildCapf2022ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2022ThematicRelease(first, { ...second, rows: second.rows.slice(1) }), /Incomplete .* coverage/);
  const withdrawn = second.rows[39];
  withdrawn.views = { 'nda-maths': first.rows[42].views['nda-maths'] };
  assert.throws(() => buildCapf2022ThematicRelease(first, second), /explicit withdrawal with rationale and no placements for Q40/);
  delete withdrawn.views;
  second.rows[20].questionId = 'capf-2022-i-21';
  assert.throws(() => buildCapf2022ThematicRelease(first, second), /Invalid source identity or hash.*Q21/);
});

test('the whole CAPF 2022 review consumes both narrow Q43 transfers as exact before-state', () => {
  const result = buildCapf2022ThematicRelease(...packets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.reviewedViewPairs, 124 * THEMATIC_TARGETS.length);
  assert.ok(result.release.placements.every(row => row.questionId !== 'capf-2022-i-40'));
  const q43 = result.release.placements.filter(row => row.questionId === 'capf-2022-i-43');
  assert.deepEqual(q43.map(row => row.viewId), ['cse-csat', 'nda-maths']);
  for (const row of q43) {
    const leaf = q43Leaves[row.viewId];
    assert.equal(row.primaryLeafId, leaf);
    assert.deepEqual(row.previousLeafIds, [leaf]);
    assert.equal(row.legacy.primaryLeafId, leaf);
    assert.deepEqual(row.legacy.previousLeafIds, [leaf]);
    assert.equal(row.expectedAnswerHash, sha256Json(['B']));
  }
});

test('prior Q43 transfers cannot resolve a disagreement or override a fresh decision', () => {
  const [first, second] = packets();
  second.rows[42].views['nda-maths'] = fixtureNoFit();
  const pending = buildCapf2022ThematicRelease(first, second);
  assert.equal(pending.release, undefined);
  assert.deepEqual(pending.report.unresolved.map(({ number, viewId, reasons }) => [number, viewId, reasons]),
    [[43, 'nda-maths', ['different decision or leaf']]]);

  first.rows[42].views['nda-maths'] = fixtureNoFit();
  const result = buildCapf2022ThematicRelease(first, second);
  assert.deepEqual(result.report.unresolved, []);
  const removal = result.release.placements.find(row => row.questionId === 'capf-2022-i-43' && row.viewId === 'nda-maths');
  assert.equal(removal.primaryLeafId, null);
  assert.deepEqual(removal.previousLeafIds, [ndaSampleSpace]);
  assert.deepEqual(removal.legacy, { primaryLeafId: null, additionalLeafIds: [], previousLeafIds: [ndaSampleSpace] });
});
