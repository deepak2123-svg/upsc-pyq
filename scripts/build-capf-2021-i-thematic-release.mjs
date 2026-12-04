import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2021-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2021-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2021-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2021-i-thematic-v1';
const clockPath = '/question-figures/capf-2021-i-q19-clock.png';
const clockAssetHash = 'f1e04b1cd44cdb2c5d888026089247811761f551aa995f282ad3ac25d946459a';

function preserveClockFigure(rows) {
  const figureQuestions = paper.questions.filter(question => question.requiresFigure || question.figureKey || question.optionFigures);
  assert.deepEqual(figureQuestions.map(question => question.questionNumber), [19], 'CAPF 2021 figure roster changed.');
  const [question] = figureQuestions;
  assert.equal(question.id, 'capf-2021-i-19');
  assert.equal(question.requiresFigure, true);
  assert.equal(question.source.originalPage, 9);
  assert.equal(question.figureKey, clockPath);
  assert.equal(question.source.figureSha256, clockAssetHash);
  assert.equal(sha256(readFileSync(new URL('../public' + clockPath, import.meta.url))), clockAssetHash, 'CAPF 2021 Q19 clock PNG changed.');
  assert.equal(question.figureAfter, question.promptLines[0], 'CAPF 2021 Q19 figure must precede the follow-up prompt.');
  rows[18].expectedFigureAssetHash = clockAssetHash;
}

function verifyReusedSourceRows() {
  assert.equal(Object.keys(paper.baselines).length, 25, 'CAPF 2021 source occurrence accounting changed.');
  const legacyById = new Map(legacyQuestions.map(question => [question.id, question]));
  for (const question of paper.questions) {
    const before = paper.baselines[question.id];
    const legacy = legacyById.get(question.id);
    assert.equal(Boolean(legacy), Boolean(before), `CAPF 2021 legacy occurrence changed for ${question.id}.`);
    if (legacy) {
      const { id, exam, year, paper: paperNumber, questionNumber, answer } = question;
      assert.deepEqual([legacy.id, legacy.exam, legacy.year, legacy.paper, legacy.questionNumber, legacy.answer],
        [id, exam, year, paperNumber, questionNumber, answer], `CAPF 2021 legacy identity or answer changed for ${id}.`);
      assert.equal(legacy.sourceTextHash, before.sourceTextHash, `CAPF 2021 legacy source hash changed for ${id}.`);
      assert.equal(sha256(legacy.sourceText), before.sourceTextHash, `CAPF 2021 legacy source text changed for ${id}.`);
      assert.deepEqual(legacy.options, before.options, `CAPF 2021 legacy options changed for ${id}.`);
    }
  }
}

export function capf2021SourceEvidence(sourcePdf) {
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2021, bookletCode: 'JNMK-F-BGS', droppedQuestions: [], keyRowsPerColumn: 15,
    materialHash: 'bc76eb0b07c7f0247cc53839604ef5bf2b001bb2a511a10b8175f774b4cef128',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), '07b509845d80b408036b88f8a3870e995c915f9628b4fec8a3e4172000f23451', 'CAPF 2021 scoring policy changed.');
  assert.deepEqual(source.rows.map(row => row.questionId), source.rows.map(row => `${paper.paperId}-${row.number}`), 'CAPF 2021 canonical IDs changed.');
  verifyReusedSourceRows();
  preserveClockFigure(source.rows);
  return source;
}

export function buildCapf2021ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2021SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2021_review_a', 'capf_2021_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2021ThematicRelease);
}
