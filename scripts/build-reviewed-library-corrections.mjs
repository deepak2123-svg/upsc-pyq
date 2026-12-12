import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import libraryCorrections from '../content/audits/reviewed-library-corrections-v1.json' with { type: 'json' };
import scienceCorrections from '../content/audits/reviewed-science-library-corrections-v1.json' with { type: 'json' };
import allExamTopicCorrections from '../content/audits/reviewed-all-exam-topic-corrections-v1.json' with { type: 'json' };
import allExamScienceCorrections from '../content/audits/reviewed-all-exam-science-corrections-v1.json' with { type: 'json' };
import nda2018Restoration from '../content/audits/nda-2018-i-source-restoration.json' with { type: 'json' };
import thematicReleases from '../content/thematic-placement-releases.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { getPreparationInventory } from '../lib/preparation-catalog.ts';
import { PREPARATION_EXAMS } from '../lib/preparation-exams.ts';
import { PDF_GS_VERSION } from '../lib/prelims-pdf-projection.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { applyThematicPlacementReleases, beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildThematicPlacementRelease, writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const batches = new Map([
  ['library', libraryCorrections],
  ['science', scienceCorrections],
  ['all-exam-topics', allExamTopicCorrections],
  ['all-exam-science', allExamScienceCorrections],
]);
const canonical = new Map(historicalPyqQuestions.map(question => [question.id, question]));
const hash = content => createHash('sha256').update(content).digest('hex');
const hashJson = content => hash(JSON.stringify(content));
const readContent = path => JSON.parse(readFileSync(new URL('../content/' + path, import.meta.url), 'utf8'));

function publishedPaper(id) {
  assert.match(id, /^[a-z0-9-]+$/);
  if (id === 'nda-2024-ii') {
    const release = readContent(id + '-reviewed-paper.json');
    const policy = readContent(id + '-review-policy.json');
    const register = readContent('audits/' + id + '-paper-register.json');
    const review = readContent('audits/' + id + '-review.json');
    const adjudication = readContent('audits/' + id + '-archived-key-adjudication.json');
    assert.equal(register.paperId, release.paperId);
    assert.equal(review.paperId, release.paperId);
    return { release, policy, source: register.sourceIdentity, archived: { register, review, adjudication } };
  }
  const release = readContent(id + '-official-paper.json');
  const policy = readContent(id + '-official-review-policy.json');
  if (release.source) {
    assert.equal(release.paperId, id, `Unexpected released paper for ${id}.`);
    return { release, policy, source: release.source };
  }
  if (!release.paperId) {
    const { exam, year, bookletSeries, originalPdfSha256 } = release.questions[0].source;
    return { release, policy, source: { exam, year, bookletSeries, originalPdfSha256 } };
  }
  const register = readContent('audits/' + id + '-paper-register.json');
  assert.equal(register.paperId, release.paperId, `Unexpected source register for ${id}.`);
  assert.equal(register.key.sha256, release.evidence.sha256, `Released key differs from the source register for ${id}.`);
  assert.equal(register.identity.expected, release.questions.length, `Unexpected numbered roster for ${id}.`);
  const { exam, year, series: bookletSeries } = register.identity;
  return { release, policy, source: { exam, year, bookletSeries, originalPdfSha256: register.original.sha256 } };
}

function sourceRegister({ id, expectedQuestionCount, questionPaperSha256, keySha256 }, { release, policy, source: identity, archived }) {
  assert.equal(identity.originalPdfSha256, questionPaperSha256, `Question paper changed for ${id}.`);
  assert.equal(release.evidence.sha256, keySha256, `Answer key changed for ${id}.`);
  const expectedQuestionNumbers = Array.from({ length: expectedQuestionCount }, (_, index) => index + 1);
  const { exam, year, bookletSeries } = identity;
  if (archived) {
    const { register, review, adjudication } = archived;
    assert.equal(adjudication.paperId, release.paperId);
    assert.equal(adjudication.archivedScanSha256, keySha256);
    assert.deepEqual(review.questionSlots.map(slot => slot.number), expectedQuestionNumbers);
    assert.deepEqual(register.expectedQuestionNumbers, expectedQuestionNumbers);
    assert.deepEqual(Object.keys(policy).sort(), review.questionSlots.map(slot => slot.canonicalQuestionId).sort());
    const questions = new Map(release.questions.map(question => [question.questionNumber, question]));
    const keyDecisions = new Map(adjudication.decisions.map(decision => [decision.number, decision]));
    const kept = review.questionSlots.filter(slot => slot.disposition !== 'withdrawn');
    assert.deepEqual([...questions.keys()], kept.map(slot => slot.number));
    for (const { number, canonicalQuestionId, disposition } of review.questionSlots) {
      assert.equal(policy[canonicalQuestionId]?.status, disposition);
      const question = questions.get(number);
      if (!question) continue;
      const { source } = question;
      assert.equal(question.id, canonicalQuestionId);
      assert.deepEqual([source.exam, source.year, source.bookletSeries, source.originalPdfSha256],
        [exam, year, bookletSeries, questionPaperSha256]);
      if (source.answerStatus === 'archived-final-key') {
        assert.equal(source.archivedKeySha256, keySha256);
        assert.equal(source.archivedKeyIdentityVerified, true);
        assert.deepEqual(acceptedAnswerOptions(question), [keyDecisions.get(number)?.answer]);
      } else {
        assert.equal(source.answerStatus, disposition);
      }
    }
    const questionSlots = review.questionSlots.map(({ number, canonicalQuestionId, disposition, answerReviewReference }) =>
      ({ number, questionId: canonicalQuestionId, disposition, evidence: answerReviewReference }));
    return { paperId: id, exam, year, expectedQuestionNumbers, questionSlots };
  }
  assert.deepEqual(release.questions.map(question => question.questionNumber), expectedQuestionNumbers, `Incomplete roster for ${id}.`);
  const roster = new Set(release.questions.map(question => question.id));
  assert.ok([...roster].every(questionId => Object.hasOwn(policy, questionId)), `Incomplete review policy for ${id}.`);
  for (const [questionId, entry] of Object.entries(policy)) {
    if (!roster.has(questionId)) assert.equal(entry.status, 'duplicate', `Unexpected policy entry for ${questionId} in ${id}.`);
  }
  const questionSlots = release.questions.map(question => {
    const { id: questionId, questionNumber: number, source } = question;
    const disposition = policy[questionId].status;
    assert.deepEqual([source.exam, source.year, source.bookletSeries, source.originalPdfSha256, source.keySha256, source.answerStatus],
      [exam, year, bookletSeries, questionPaperSha256, keySha256, disposition], `Changed source or answer policy for ${questionId}.`);
    return { number, questionId, disposition, evidence: `${release.evidence.status} for ${id}, Series ${bookletSeries}, question ${number}.` };
  });
  return { paperId: id, exam, year, expectedQuestionNumbers, questionSlots };
}

function forLayout(value, layout) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  assert.deepEqual(Object.keys(value).sort(), ['legacy', 'pdf'], 'A layout-specific decision must specify both layouts.');
  return value[layout];
}

// Preserve the coordinates recorded by the older thematic audits. The source
// review located these same questions in the original bilingual Series A scan.
const nda2018ArchivedPages = new Map([[69, 12], [89, 16], [96, 17], [114, 20]]);

export function assertReviewedCorrectionSourcePages({ paperId, questionId, number, pages }, source) {
  const originalPages = source.originalPages ?? [source.originalPage];
  const archivedPage = paperId === 'nda-2018-i' && questionId === 'nda-2018-i-' + number
    ? nda2018ArchivedPages.get(number) : undefined;
  if (archivedPage === undefined) {
    assert.deepEqual(originalPages, pages, `Source pages changed for ${questionId}.`);
    return;
  }
  const [printedPage] = nda2018Restoration.pageRanges.find(([, first, last]) =>
    number >= first && number <= last) ?? [];
  assert.ok(printedPage, `Missing reviewed Series A page for ${questionId}.`);
  assert.deepEqual(pages, [archivedPage], `Archived source page changed for ${questionId}.`);
  assert.deepEqual(
    [source.exam, source.year, source.paper, source.bookletSeries, source.questionNumber,
      source.originalPdfSha256, source.keySha256],
    ['NDA', 2018, 'I', 'A', number, nda2018Restoration.sourcePdfSha256, nda2018Restoration.keyPdfSha256],
    `Source identity changed for ${questionId}.`,
  );
  assert.deepEqual(
    [originalPages, source.originalPage, source.printedPage],
    [[printedPage], printedPage, printedPage],
    `Restored source page changed for ${questionId}.`,
  );
}

function correctionEvidence(row, published, layout) {
  const { questionId, paperId, number, expectedSourceTextHash, expectedOptionsHash } = row;
  const question = canonical.get(questionId);
  const paper = published.get(paperId);
  const original = paper?.release.questions.find(candidate => candidate.questionNumber === number);
  assert.ok(question && original?.id === questionId && questionEligible(questionId), `Unknown or ineligible correction ${questionId}.`);
  assert.equal(questionReview(questionId)?.status, paper.policy[questionId]?.status, `Runtime answer policy changed for ${questionId}.`);
  for (const version of [original, question]) {
    assertReviewedCorrectionSourcePages(row, version.source);
    const prior = paperId === 'nda-2018-ii' ? original.source.previousSourceEvidence : undefined;
    if (prior && prior.sourceTextHash === expectedSourceTextHash) {
      assert.deepEqual(prior, { sourceTextHash: expectedSourceTextHash, optionsHash: expectedOptionsHash,
        answerHash: row.expectedAcceptedAnswersHash, sharedContextHash: row.expectedSharedContextHash },
      `Archived reproduction evidence changed for ${questionId}.`);
      assert.equal(hash(version.sourceText), original.sourceTextHash, `Restored source text changed for ${questionId}.`);
      assert.equal(hashJson(version.options), hashJson(original.options), `Restored options changed for ${questionId}.`);
      assert.equal(hashJson(acceptedAnswerOptions(version).sort()), prior.answerHash, `Accepted answers changed for ${questionId}.`);
      assert.deepEqual(version.sharedContext, original.sharedContext, `Restored passage changed for ${questionId}.`);
      continue;
    }
    assert.equal(version.sourceTextHash, expectedSourceTextHash, `Source text hash changed for ${questionId}.`);
    assert.equal(hash(version.sourceText), expectedSourceTextHash, `Source text changed for ${questionId}.`);
    assert.equal(hashJson(version.options), expectedOptionsHash, `Options changed for ${questionId}.`);
    assert.equal(hashJson(acceptedAnswerOptions(version).sort()), row.expectedAcceptedAnswersHash, `Accepted answers changed for ${questionId}.`);
    assert.equal(version.sharedContext ? hashJson(version.sharedContext) : null, row.expectedSharedContextHash, `Passage changed for ${questionId}.`);
  }
  const viewIds = Object.keys(row.previous).sort();
  for (const review of row.reviews) {
    assert.deepEqual(Object.keys(review.placements).sort(), viewIds, `Incomplete destination review for ${questionId} by ${review.reviewerId}.`);
  }
  const decisions = viewIds.map(viewId => ({
    viewId,
    reviews: row.reviews.map(({ reviewerId, confidence, rationale, placements, noFitRationale }) => {
      const leafId = forLayout(placements[viewId], layout);
      if (leafId === null) return { reviewerId, confidence, rationale: noFitRationale?.[viewId], decision: 'no-fit', placements: [] };
      return { reviewerId, confidence, rationale, decision: 'approved', placements: [{ leafId, role: 'primary' }] };
    }),
  }));
  return { questionId, paperId, number, expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash: row.expectedAcceptedAnswersHash, decisions };
}

function captureBaseline(corrections, layout) {
  const preview = layout === 'pdf' ? '1' : '0';
  const releaseIndex = thematicReleases.releases.findIndex(release => release.revision === corrections.revision);
  const priorReleases = releaseIndex === -1 ? thematicReleases.releases : thematicReleases.releases.slice(0, releaseIndex);
  const previous = process.env.UPSC_PDF_GS_PREVIEW;
  process.env.UPSC_PDF_GS_PREVIEW = preview;
  try {
    const leaves = [];
    const runtime = [];
    for (const target of PREPARATION_EXAMS) {
      const initial = beforeThematicPlacementReleases(getPreparationInventory(target));
      const inventory = applyThematicPlacementReleases(initial, canonical, layout === 'pdf' ? PDF_GS_VERSION : undefined, priorReleases);
      for (const { id: viewId, subjectIds } of inventory.preparationViews) {
        const nodes = inventory.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly && subjectIds.includes(node.subjectId));
        leaves.push(...nodes.map(node => ({ viewId, leafId: node.id })));
        for (const row of corrections.questions) {
          if (!Object.hasOwn(row.previous, viewId)) continue;
          const { exam, year } = canonical.get(row.questionId);
          const actual = nodes.filter(node => node.questionIdsByExam[exam].includes(row.questionId)).map(node => node.id).sort();
          assert.deepEqual(actual, forLayout(row.previous[viewId], layout), `Before membership changed for ${row.questionId} in ${viewId} (${layout}).`);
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

export function buildReviewedLibraryCorrections(batch = 'library') {
  const corrections = batches.get(batch);
  assert.ok(corrections, `Unknown thematic correction batch: ${batch}.`);
  const published = new Map(corrections.papers.map(({ id }) => [id, publishedPaper(id)]));
  const papers = corrections.papers.map(row => sourceRegister(row, published.get(row.id)));
  const evidence = layout => ({ expectedPaperIds: [...published.keys()], papers,
    questions: corrections.questions.map(row => correctionEvidence(row, published, layout)),
  });
  const correctionScope = new Map(corrections.questions.map(({ questionId, previous }) => [questionId, new Set(Object.keys(previous))]));
  return buildThematicPlacementRelease({
    revision: corrections.revision,
    officialEvidence: evidence('pdf'),
    officialBaseline: captureBaseline(corrections, 'pdf'),
    legacyEvidence: evidence('legacy'),
    legacyBaseline: captureBaseline(corrections, 'legacy'),
  }, { correctionScope, preserveTargetApplicability: batch === 'all-exam-topics' || batch === 'all-exam-science' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { check: { type: 'boolean' }, batch: { type: 'string' } } });
  const release = buildReviewedLibraryCorrections(values.batch);
  writeThematicPlacementRelease(release, { checkOnly: values.check });
  process.stdout.write(JSON.stringify({ revision: release.revision, placements: release.placements.length, checkOnly: values.check === true }) + '\n');
}
