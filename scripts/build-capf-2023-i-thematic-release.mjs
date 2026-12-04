import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2023-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2023-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2023-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { questionContentRevision, questionExclusion } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2023-i-thematic-v1';

function captureMaterialRepair(source) {
  const id = 'capf-2023-i-95';
  const row = source.rows[94];
  const legacy = legacyQuestions.find(question => question.id === id);
  const before = paper.baselines[id];
  assert.equal(row.questionId, id, 'Expected original CAPF 2023 Q95 identity.');
  assert.equal(row.expectedSourceTextHash, '2c84da3816f658c39b1a55ea859c20df6bd8d1be71e46dd1a02bad214f29eb3b',
    'The corrected Q95 matching table changed.');
  assert.equal(row.expectedOptionsHash, '306792e3cf8704ee6961de9330a73cb77aba3e55632f3096d03ff7228f0b48e5',
    'The corrected Q95 option codes changed.');
  assert.equal(row.expectedAnswerHash, sha256Json(['D']), 'The official Q95 answer changed.');
  assert.equal(before.sourceTextHash, '5b3743de695be66681bb1545f59a9f0e2ffc52a5921044b4ac49ffbdbfc2a6a3',
    'The preserved Q95 source text hash changed.');
  assert.equal(sha256Json(before.options), '86e0e42221d70e083b4dabbab0f495cef9753748c099334d36b05ef158be7573',
    'The preserved Q95 options changed.');
  assert.equal(legacy?.sourceTextHash, before.sourceTextHash, 'The original Q95 record no longer matches its preserved baseline.');
  assert.equal(sha256(legacy.sourceText), before.sourceTextHash, 'The old Q95 wording changed.');
  assert.deepEqual(legacy.options, before.options, 'The old Q95 option codes changed.');
  assert.equal(legacy.answer, 'D', 'The historical Q95 answer changed.');
  assert.equal(questionContentRevision(id), 1, 'Q95 must retain its material content revision.');
  assert.match(questionExclusion(id, 0), /predates a material correction/, 'Historical Q95 must remain excluded.');
  assert.equal(questionExclusion(id, 1), null, 'Corrected Q95 must remain eligible for scoring.');
  row.expectedContentRevision = 1;
  row.previousSourceTextHash = before.sourceTextHash;
  row.previousOptionsHash = sha256Json(before.options);
}

function verifySharedTable(source) {
  const sharedHash = '25ca6f0932ef0bcfdd58cd671a2490f87bbd12fe902507e700db3dfbe23e72f2';
  const sharedQuestionNumbers = paper.questions.filter(question => question.sharedContext?.id === 'capf-2023-i-78-80-vowel-table')
    .map(question => question.questionNumber);
  assert.deepEqual(sharedQuestionNumbers, [78, 79, 80], 'Unexpected CAPF 2023 shared table roster.');
  for (const number of sharedQuestionNumbers) {
    const question = paper.questions[number - 1];
    assert.equal(source.rows[number - 1].expectedSharedContextHash, sharedHash, `Shared table changed for Q${number}.`);
    assert.equal(question.source.originalPage, 27, `Shared table page changed for Q${number}.`);
    assert.deepEqual(question.promptLines.slice(0, question.sharedContext.promptLines.length), question.sharedContext.promptLines,
      `Shared table missing from standalone Q${number}.`);
  }
}

export function capf2023SourceEvidence(sourcePdf) {
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2023, bookletCode: 'FWLB-F-GAI', droppedQuestions: [70, 102, 111],
    materialHash: '33d345aa10d5534d66b652a1ad1ad23e890077a8a30148c63ffcf5199009ddc9',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), 'd62cb0dd9f492a49bd5c8e56b743fd0d21f1dc046615ab3d70cb96480f8e12b8', 'CAPF 2023 scoring policy changed.');
  assert.equal(Object.keys(paper.baselines).length, 27, 'The source occurrence reconciliation changed.');
  assert.equal(key.corroboratingCopy, paper.evidence.corroboratingCopy, 'The corroborating key location changed.');
  assert.equal(key.corroboratingSha256, '0544cb130e917f43c31aa3d13e762368fc990971621976ab95209eea42129206',
    'The preserved corroborating key hash changed.');
  captureMaterialRepair(source);
  verifySharedTable(source);
  for (const slot of source.papers[0].questionSlots) {
    if (slot.disposition === 'withdrawn') Object.assign(slot, source.rows[slot.number - 1]);
  }
  return source;
}

export function buildCapf2023ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2023SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2023_review_a', 'capf_2023_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2023ThematicRelease);
}
