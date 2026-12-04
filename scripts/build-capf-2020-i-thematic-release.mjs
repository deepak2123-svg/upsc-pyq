import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2020-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2020-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2020-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2020-i-thematic-v1';
const wheelPath = '/question-figures/capf-2020-i-q123-number-wheel.png';
const wheelAssetHash = '7a597cab38831f255408f56e37e8c81403263a22f3e733c7d1d3149429c81447';

function verifyWheelFigure(rows) {
  const figureQuestions = paper.questions.filter(question => question.requiresFigure || question.figureKey || question.optionFigures);
  assert.deepEqual(figureQuestions.map(question => question.questionNumber), [123], 'CAPF 2020 figure roster changed.');
  const [question] = figureQuestions;
  assert.equal(question.requiresFigure, true);
  assert.equal(question.source.originalPage, 43);
  assert.equal(question.figureKey, wheelPath);
  assert.equal(question.source.figureSha256, wheelAssetHash);
  assert.equal(sha256(readFileSync(new URL('../public' + wheelPath, import.meta.url))), wheelAssetHash, 'CAPF 2020 Q123 wheel PNG changed.');
  assert.equal(question.figureAfter, question.promptLines[0], 'CAPF 2020 Q123 figure must follow its opening question.');
  rows[122].expectedFigureAssetHash = wheelAssetHash;
}

function verifyReusedSourceRows() {
  assert.equal(Object.keys(paper.baselines).length, 22, 'CAPF 2020 source occurrence accounting changed.');
  const legacyById = new Map(legacyQuestions.map(question => [question.id, question]));
  const reusedIds = [];
  for (const question of paper.questions) {
    const baseline = paper.baselines[question.id];
    const legacy = legacyById.get(question.id);
    assert.equal(Boolean(legacy), Boolean(baseline), `CAPF 2020 legacy occurrence changed for ${question.id}.`);
    if (!legacy) continue;
    reusedIds.push(question.id);
    const { id, exam, year, paper: paperNumber, questionNumber, answer } = question;
    assert.deepEqual([legacy.id, legacy.exam, legacy.year, legacy.paper, legacy.questionNumber, legacy.answer],
      [id, exam, year, paperNumber, questionNumber, answer], `CAPF 2020 legacy identity or answer changed for ${id}.`);
    assert.equal(legacy.sourceTextHash, baseline.sourceTextHash, `CAPF 2020 legacy source hash changed for ${id}.`);
    assert.equal(sha256(legacy.sourceText), baseline.sourceTextHash, `CAPF 2020 legacy source text changed for ${id}.`);
    assert.deepEqual(legacy.options, baseline.options, `CAPF 2020 legacy options changed for ${id}.`);
  }
  assert.deepEqual(reusedIds.sort(), Object.keys(paper.baselines).sort(), 'CAPF 2020 reused source roster changed.');
}

export function capf2020SourceEvidence(sourcePdf) {
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2020, bookletCode: 'VMI-U-LHW', droppedQuestions: [], keyRowsPerColumn: 15,
    materialHash: '2211c807952c43d70264a5af3e2d585bd18c8c1ba20ed5558a40bce49ed46f4b',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), '4edf427f6fc235d26e1ee58cf94ce4b3fff1509cb8d9e5a96aab2b87bdceb6e3', 'CAPF 2020 scoring policy changed.');
  assert.deepEqual(source.rows.map(row => row.questionId), source.rows.map(row => `${paper.paperId}-${row.number}`), 'CAPF 2020 canonical IDs changed.');
  verifyReusedSourceRows();
  verifyWheelFigure(source.rows);

  const match = paper.questions[83];
  assert.equal(match.source.originalPage, 29);
  assert.equal(match.promptLines[1], '| List I (Name of Shifting Cultivation) | List II (Country) |');
  assert.equal(match.promptLines.at(-1), 'Code :');
  const legacyOptions = paper.baselines[match.id].options;
  assert.deepEqual(match.options, Object.fromEntries(Object.entries(legacyOptions).map(([label, code]) => [label, 'A B C D | ' + code])),
    'CAPF 2020 Q84 must keep the original column labels and option values.');
  return source;
}

export function buildCapf2020ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2020SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2020_review_a', 'capf_2020_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2020ThematicRelease);
}
