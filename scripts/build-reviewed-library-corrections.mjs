import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import corrections from '../content/audits/reviewed-library-corrections-v1.json' with { type: 'json' };
import capf2022 from '../content/capf-2022-i-official-paper.json' with { type: 'json' };
import capf2022Policy from '../content/capf-2022-i-official-review-policy.json' with { type: 'json' };
import csat2025 from '../content/cse-2025-csat-official-paper.json' with { type: 'json' };
import csat2025Policy from '../content/cse-2025-csat-official-review-policy.json' with { type: 'json' };
import { getPreparationInventory } from '../lib/preparation-catalog.ts';
import { PREPARATION_EXAMS } from '../lib/preparation-exams.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildThematicPlacementRelease, writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const published = new Map([[capf2022.paperId, [capf2022, capf2022Policy]], [csat2025.paperId, [csat2025, csat2025Policy]]]);
const canonical = new Map(historicalPyqQuestions.map(question => [question.id, question]));
const hash = content => createHash('sha256').update(content).digest('hex');
const hashJson = content => hash(JSON.stringify(content));

function sourceRegister({ id, expectedQuestionCount, questionPaperSha256, keySha256 }) {
  const [release, policy] = published.get(id) ?? [];
  assert.equal(release?.source.originalPdfSha256, questionPaperSha256, `Question paper changed for ${id}.`);
  assert.equal(release.evidence.sha256, keySha256, `Answer key changed for ${id}.`);
  const expectedQuestionNumbers = Array.from({ length: expectedQuestionCount }, (_, index) => index + 1);
  assert.deepEqual(release.questions.map(question => question.questionNumber), expectedQuestionNumbers, `Incomplete roster for ${id}.`);
  assert.deepEqual(Object.keys(policy).sort(), release.questions.map(question => question.id).sort(), `Incomplete review policy for ${id}.`);
  const { exam, year, bookletSeries } = release.source;
  const questionSlots = release.questions.map(question => {
    const { id: questionId, questionNumber: number, source } = question;
    const disposition = policy[questionId].status;
    assert.deepEqual([source.exam, source.year, source.bookletSeries, source.originalPdfSha256, source.keySha256, source.answerStatus],
      [exam, year, bookletSeries, questionPaperSha256, keySha256, disposition], `Changed source or answer policy for ${questionId}.`);
    return { number, questionId, disposition, evidence: `${release.evidence.status} for ${id}, Series ${bookletSeries}, question ${number}.` };
  });
  return { paperId: id, exam, year, expectedQuestionNumbers, questionSlots };
}

function correctionEvidence(row) {
  const { questionId, paperId, number, pages, expectedSourceTextHash, expectedOptionsHash } = row;
  const question = canonical.get(questionId);
  const original = published.get(paperId)?.[0].questions[number - 1];
  assert.ok(question && original?.id === questionId && questionEligible(questionId), `Unknown or ineligible correction ${questionId}.`);
  assert.equal(questionReview(questionId)?.status, original.source.answerStatus, `Runtime answer policy changed for ${questionId}.`);
  for (const version of [original, question]) {
    const source = version.source;
    assert.deepEqual(source.originalPages ?? [source.originalPage], pages, `Source pages changed for ${questionId}.`);
    assert.equal(version.sourceTextHash, expectedSourceTextHash, `Source text hash changed for ${questionId}.`);
    assert.equal(hash(version.sourceText), expectedSourceTextHash, `Source text changed for ${questionId}.`);
    assert.equal(hashJson(version.options), expectedOptionsHash, `Options changed for ${questionId}.`);
    assert.equal(hashJson(version.acceptedAnswers), row.expectedAcceptedAnswersHash, `Accepted answers changed for ${questionId}.`);
    assert.equal(version.sharedContext ? hashJson(version.sharedContext) : null, row.expectedSharedContextHash, `Passage changed for ${questionId}.`);
  }
  const viewIds = Object.keys(row.previous).sort();
  for (const review of row.reviews) {
    assert.deepEqual(Object.keys(review.placements).sort(), viewIds, `Incomplete destination review for ${questionId} by ${review.reviewerId}.`);
  }
  const decisions = viewIds.map(viewId => ({
    viewId,
    reviews: row.reviews.map(({ reviewerId, confidence, rationale, placements }) => ({
      reviewerId, confidence, rationale, decision: 'approved', placements: [{ leafId: placements[viewId], role: 'primary' }],
    })),
  }));
  return { questionId, paperId, number, expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash: row.expectedAcceptedAnswersHash, decisions };
}

function captureBaseline(preview) {
  const previous = process.env.UPSC_PDF_GS_PREVIEW;
  process.env.UPSC_PDF_GS_PREVIEW = preview;
  try {
    const leaves = [];
    const runtime = [];
    for (const target of PREPARATION_EXAMS) {
      const inventory = beforeThematicPlacementReleases(getPreparationInventory(target));
      for (const { id: viewId, subjectIds } of inventory.preparationViews) {
        const nodes = inventory.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly && subjectIds.includes(node.subjectId));
        leaves.push(...nodes.map(node => ({ viewId, leafId: node.id })));
        for (const row of corrections.questions) {
          if (!Object.hasOwn(row.previous, viewId)) continue;
          const { exam, year } = canonical.get(row.questionId);
          const actual = nodes.filter(node => node.questionIdsByExam[exam].includes(row.questionId)).map(node => node.id).sort();
          assert.deepEqual(actual, row.previous[viewId], `Before membership changed for ${row.questionId} in ${viewId} (preview ${preview}).`);
          runtime.push(...actual.map(leafId => ({ questionId: row.questionId, exam, year, viewId, leafId })));
        }
      }
    }
    return { leaves, runtime };
  } finally {
    if (previous === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = previous;
  }
}

export function buildReviewedLibraryCorrections() {
  const papers = corrections.papers.map(sourceRegister);
  const questions = corrections.questions.map(correctionEvidence);
  const correctionScope = new Map(questions.map(({ questionId, decisions }) => [questionId, new Set(decisions.map(row => row.viewId))]));
  const evidence = { expectedPaperIds: [...published.keys()], papers, questions };
  return buildThematicPlacementRelease({
    revision: corrections.revision,
    officialEvidence: evidence,
    officialBaseline: captureBaseline('1'),
    legacyEvidence: evidence,
    legacyBaseline: captureBaseline('0'),
  }, { correctionScope });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { check: { type: 'boolean' } } });
  const release = buildReviewedLibraryCorrections();
  writeThematicPlacementRelease(release, { checkOnly: values.check });
  process.stdout.write(JSON.stringify({ revision: release.revision, placements: release.placements.length, checkOnly: values.check === true }) + '\n');
}
