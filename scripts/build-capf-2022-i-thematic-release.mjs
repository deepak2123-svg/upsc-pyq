import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2022-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2022-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2022-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { questionContentRevision, questionCorrectionNotice, questionExclusion } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2022-i-thematic-v1';
const correctedNumbers = [[21, 96], [62, 112], [66, 116]];

function preserveSourceNumberCorrections(source) {
  assert.equal(Object.keys(paper.baselines).length, 23, 'CAPF 2022 source occurrence accounting changed.');
  assert.deepEqual(Object.keys(policy).filter(id => policy[id].sourceCorrection).sort(),
    correctedNumbers.map(([historicalNumber]) => `${paper.paperId}-${historicalNumber}`), 'CAPF 2022 source correction roster changed.');
  for (const [historicalNumber, printedNumber] of correctedNumbers) {
    const historicalId = `${paper.paperId}-${historicalNumber}`;
    const row = source.rows[printedNumber - 1];
    const actualAtOldNumber = source.rows[historicalNumber - 1];
    const old = legacyQuestions.find(question => question.id === historicalId);
    const before = paper.baselines[historicalId];
    const original = paper.questions[printedNumber - 1];
    const label = `CAPF 2022 printed Q${printedNumber}`;
    assert.equal(row.questionId, historicalId, `Historical ID changed for ${label}.`);
    assert.equal(actualAtOldNumber.questionId, `${paper.paperId}-original-${historicalNumber}`, `Original Q${historicalNumber} lost its own ID.`);
    assert.equal(original.source.legacyPrintedNumber, historicalNumber, `Historical number changed for ${label}.`);
    assert.deepEqual(policy[historicalId].sourceCorrection, { exam: 'CAPF', year: 2022, paper: 'I', questionNumber: printedNumber });
    assert.equal(old?.questionNumber, historicalNumber, `Historical source number changed for ${label}.`);
    assert.equal(old.sourceTextHash, before.sourceTextHash, `Historical text hash changed for ${label}.`);
    assert.equal(sha256(old.sourceText), before.sourceTextHash, `Historical wording changed for ${label}.`);
    assert.deepEqual(old.options, before.options, `Historical options changed for ${label}.`);
    assert.deepEqual([old.answer], original.acceptedAnswers, `Historical answer changed for ${label}.`);
    assert.equal(questionContentRevision(historicalId), 0, `Content revision changed for ${label}.`);
    assert.equal(questionExclusion(historicalId, 0), null, `Snapshot scoring changed for ${label}.`);
    const notice = `Source corrected to CAPF 2022 · I · Q${printedNumber}. Your saved question is unchanged.`;
    assert.equal(questionCorrectionNotice(old), notice, `Snapshot number correction notice changed for ${label}.`);
    assert.equal(questionCorrectionNotice(original), null, `The current source displays a stale correction notice for ${label}.`);
    row.expectedContentRevision = 0;
    row.previousSourceTextHash = before.sourceTextHash;
    row.previousOptionsHash = sha256Json(before.options);
    row.previousPrintedNumber = historicalNumber;
  }
}

export function capf2022SourceEvidence(sourcePdf) {
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2022, bookletCode: 'JDFG-U-PFT', droppedQuestions: [40], keyRowsPerColumn: 15,
    materialHash: 'c838b9c15b163460019791b3fd2146b5fa699af21d855e72dbed04bd8dd74a99',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), 'f738a6c7bd2565fe3af92e024b9119e7e9568e3c2afd9ef907f6201e42eacba5', 'CAPF 2022 scoring policy changed.');
  preserveSourceNumberCorrections(source);
  const withdrawn = source.papers[0].questionSlots[39];
  assert.equal(withdrawn.disposition, 'withdrawn');
  Object.assign(withdrawn, source.rows[39]);
  return source;
}

export function buildCapf2022ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2022SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2022_review_a', 'capf_2022_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2022ThematicRelease);
}
