import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import paper from '../content/cse-2025-csat-official-paper.json' with { type: 'json' };
import register from '../content/audits/cse-2025-csat-paper-register.json' with { type: 'json' };
import policy from '../content/cse-2025-csat-official-review-policy.json' with { type: 'json' };
import released from '../content/thematic-placement-releases.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { getPreparationInventory } from '../lib/preparation-catalog.ts';
import { PDF_GS_VERSION } from '../lib/prelims-pdf-projection.ts';
import { PREPARATION_EXAMS } from '../lib/preparation-exams.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { applyThematicPlacementReleases, beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildThematicPlacementRelease, writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';
import { THEMATIC_TARGETS, verifyThematicEvidence } from './verify-thematic-coverage.mjs';

const revision = 'cse-2025-csat-thematic-v1';
const layouts = ['pdf', 'legacy'];
const tags = new Set(['Static', 'Event-based']);
const confidences = new Set(['high', 'medium', 'low']);
const decisions = new Set(['approved', 'no-fit', 'gap']);
const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sha256Json = value => sha256(JSON.stringify(value));
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

function sourceEvidence() {
  const expectedQuestionNumbers = register.expectedQuestionNumbers;
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 80 }, (_, index) => index + 1));
  assert.deepEqual(paper.questions.map(question => question.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(Object.keys(policy).sort(), paper.questions.map(question => question.id).sort());
  const rows = paper.questions.map((original, index) => {
    const { id: questionId, questionNumber: number } = original;
    const label = `${paper.paperId} Q${number}`;
    const question = catalogue.get(questionId);
    const slot = register.printedQuestionSlots[index];
    const review = questionReview(questionId);
    assert.ok(question && questionEligible(questionId), `Missing eligible canonical question for ${label}.`);
    assert.deepEqual([slot.number, slot.canonicalId, slot.disposition], [number, questionId, 'official-final'], label);
    assert.deepEqual(review, policy[questionId], `Official review policy changed for ${label}.`);
    for (const key of ['id', 'exam', 'year', 'paper', 'questionNumber', 'sourceText', 'sourceTextHash', 'promptLines', 'options', 'sharedContext', 'figureKey', 'optionFigures']) {
      assert.deepEqual(question[key], original[key], `Canonical ${key} changed for ${label}.`);
    }
    for (const item of [original, question]) {
      assert.deepEqual(item.source.originalPages, slot.sourcePages, `Source pages changed for ${label}.`);
      assert.equal(item.source.originalPage, slot.questionPage, `Question page changed for ${label}.`);
      assert.equal(item.source.originalPdfSha256, paper.source.originalPdfSha256, `Question booklet changed for ${label}.`);
      assert.equal(item.source.keySha256, paper.evidence.sha256, `Answer key changed for ${label}.`);
      assert.equal(item.source.answerStatus, 'official-final', `Answer disposition changed for ${label}.`);
    }
    assert.equal(sha256(original.sourceText), original.sourceTextHash, `Source text hash changed for ${label}.`);
    assert.deepEqual(acceptedAnswerOptions(question), acceptedAnswerOptions(original), `Accepted answers changed for ${label}.`);
    return {
      number, questionId, paperId: paper.paperId, expectedSourceTextHash: original.sourceTextHash,
      expectedOptionsHash: sha256Json(original.options), expectedAnswerHash: sha256Json(acceptedAnswerOptions(original).sort()),
      expectedSharedContextHash: original.sharedContext ? sha256Json(original.sharedContext) : null,
    };
  });
  return {
    rows, papers: [{ paperId: paper.paperId, exam: paper.source.exam, year: paper.source.year, expectedQuestionNumbers,
      questionSlots: rows.map(({ number, questionId }) => ({ number, questionId, disposition: 'official-final',
        evidence: `CSE 2025 GS Paper II official final key, Series ${paper.evidence.series}, printed Q${number}, SHA-256 ${paper.evidence.sha256}.`,
      })),
    }],
  };
}

function bySourceRow(rows, sourceByNumber, label) {
  assert.ok(Array.isArray(rows), `Missing ${label} rows.`);
  const result = new Map();
  for (const row of rows) {
    const original = sourceByNumber.get(row?.number);
    assert.ok(original && row.questionId === original.questionId && row.sourceTextHash === original.expectedSourceTextHash,
      `Invalid source identity or hash in ${label}, Q${row?.number}.`);
    assert.ok(!result.has(row.number), `Repeated ${label} entry for Q${row.number}.`);
    result.set(row.number, row);
  }
  return result;
}

function checkedReview(review, label, final = false) {
  assert.ok(isRecord(review) && decisions.has(review.decision) && confidences.has(review.confidence) && hasText(review.rationale),
    `Incomplete ${label}.`);
  if (final) assert.ok(review.decision !== 'gap' && review.confidence === 'high' && hasText(review.competingRationale),
    `Final ${label} needs high confidence, a resolved decision and a competing rationale.`);
  if (review.decision !== 'approved') {
    assert.ok(review.primaryLeafId == null && review.additionalLeafId == null, `Non-approved ${label} contains a placement.`);
    return;
  }
  for (const [key, id] of [['primaryLeafId', review.primaryLeafId], ['additionalLeafId', review.additionalLeafId]]) {
    if (key === 'additionalLeafId' && id == null) continue;
    assert.ok(hasText(id) || (final && isRecord(id) && Object.keys(id).length === 2 && layouts.every(layout => hasText(id[layout]))),
      `Missing or invalid ${key} in ${label}.`);
  }
}

function reviewPacket(packet, expectedId, sourceByNumber) {
  assert.equal(packet?.paperId, paper.paperId);
  assert.equal(packet.reviewerId, expectedId, `Expected independent identity ${expectedId}.`);
  const rows = bySourceRow(packet.rows, sourceByNumber, expectedId);
  assert.deepEqual([...rows.keys()].sort((a, b) => a - b), [...sourceByNumber.keys()], `Incomplete ${expectedId} coverage.`);
  for (const [number, row] of rows) {
    assert.ok(tags.has(row.tag) && hasText(row.concept) && isRecord(row.views), `Missing concept, timeliness or views for Q${number} by ${expectedId}.`);
    assert.deepEqual(Object.keys(row.views).sort(), [...THEMATIC_TARGETS].sort(), `Incomplete view decisions for Q${number} by ${expectedId}.`);
    for (const [viewId, review] of Object.entries(row.views)) checkedReview(review, `${expectedId} Q${number} ${viewId}`);
  }
  return rows;
}

function baselineFor(layout, ids) {
  const priorEnv = process.env.UPSC_PDF_GS_PREVIEW;
  const index = released.releases.findIndex(row => row.revision === revision);
  const priorReleases = index < 0 ? released.releases : released.releases.slice(0, index);
  process.env.UPSC_PDF_GS_PREVIEW = layout === 'pdf' ? '1' : '0';
  try {
    const leaves = [], runtime = [];
    for (const target of PREPARATION_EXAMS) {
      const initial = beforeThematicPlacementReleases(getPreparationInventory(target));
      const inventory = applyThematicPlacementReleases(initial, catalogue, layout === 'pdf' ? PDF_GS_VERSION : undefined, priorReleases);
      for (const view of inventory.preparationViews) for (const node of inventory.nodes) {
        if (node.kind !== 'subtopic' || node.legacyOnly || !view.subjectIds.includes(node.subjectId)) continue;
        leaves.push({ viewId: view.id, leafId: node.id });
        for (const questionId of node.questionIdsByExam.CSE.filter(id => ids.has(id))) {
          runtime.push({ questionId, viewId: view.id, leafId: node.id, exam: paper.source.exam, year: inventory.questionYearsById[questionId] });
        }
      }
    }
    return { leaves, runtime };
  } finally {
    if (priorEnv === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = priorEnv;
  }
}

function normalizeReview(review, reviewerId, layout) {
  const placements = [['primary', review.primaryLeafId], ['additional', review.additionalLeafId]]
    .filter(([, id]) => id != null)
    .map(([role, id]) => ({ role, leafId: isRecord(id) ? id[layout] : id }));
  const { decision, confidence, rationale, competingRationale } = review;
  return { reviewerId, decision, confidence, rationale, placements, ...(competingRationale ? { competingRationale } : {}) };
}

function isCurrentEvents(leafId) {
  return leafId.startsWith('pdf-gs:current-events/') || leafId.startsWith('subtopic:current-affairs:');
}

function comparisonReasons(reviews, viewId, availableLeaves, tagsAgreeStatic) {
  const reasons = [];
  const [a, b] = reviews;
  if (a.decision !== b.decision || !isDeepEqualPlacements(a.placements, b.placements)) reasons.push('different decision or leaf');
  if (reviews.some(row => row.confidence !== 'high')) reasons.push('below high confidence');
  if (reviews.some(row => row.decision === 'gap')) reasons.push('taxonomy gap');
  for (const layout of layouts) for (const leafId of new Set(reviews.flatMap(row => row.placements.map(placement => placement.leafId)))) {
    if (!availableLeaves[layout].get(viewId).has(leafId)) reasons.push(`unavailable in ${layout}: ${leafId}`);
  }
  if (tagsAgreeStatic && reviews.some(row => row.placements.some(p => isCurrentEvents(p.leafId)))) reasons.push('Static question proposed for Current Events');
  return reasons;
}

function isDeepEqualPlacements(first, second) {
  return first.length === second.length && first.every((row, index) => row.leafId === second[index].leafId && row.role === second[index].role);
}

export function buildCse2025CsatThematicRelease(first, second, adjudication) {
  const source = sourceEvidence();
  const sourceByNumber = new Map(source.rows.map(row => [row.number, row]));
  const reviewA = reviewPacket(first, 'csat_semantic_a', sourceByNumber);
  const reviewB = reviewPacket(second, 'csat_semantic_b', sourceByNumber);
  const independentAdjudicator = reviewerId => hasText(reviewerId)
    && ![first, second].some(review => review.reviewerId === reviewerId.trim().toLowerCase());
  if (adjudication) {
    assert.equal(adjudication.paperId, paper.paperId);
    assert.ok(independentAdjudicator(adjudication.reviewerId), 'Adjudication requires an independent third identity.');
  }
  const finals = adjudication ? bySourceRow(adjudication.questions, sourceByNumber, 'adjudication') : new Map();
  const ids = new Set(source.rows.map(row => row.questionId));
  const baselines = Object.fromEntries(layouts.map(layout => [layout, baselineFor(layout, ids)]));
  const availableLeaves = Object.fromEntries(layouts.map(layout => [layout, new Map(THEMATIC_TARGETS.map(view =>
    [view, new Set(baselines[layout].leaves.filter(leaf => leaf.viewId === view).map(leaf => leaf.leafId))]))]));
  const evidence = Object.fromEntries(layouts.map(layout => [layout, { expectedPaperIds: [paper.paperId], papers: source.papers, questions: [] }]));
  const unresolved = [];
  const classifications = [];
  let adjudicatedViews = 0;
  let adjudicatedTags = 0;

  for (const row of source.rows) {
    const { number, questionId, expectedSourceTextHash: sourceTextHash } = row;
    const a = reviewA.get(number), b = reviewB.get(number), final = finals.get(number);
    const issue = { number, questionId, sourceTextHash };
    const finalViews = final?.views ?? {};
    assert.ok(isRecord(finalViews) && Object.keys(finalViews).every(view => THEMATIC_TARGETS.includes(view)), `Unknown adjudication view in Q${number}.`);
    const tagConflict = a.tag !== b.tag;
    const tag = final?.tag ?? (tagConflict ? undefined : a.tag);
    if (final?.tag !== undefined) {
      assert.ok(tags.has(final.tag) && hasText(final.tagRationale) && (tagConflict || hasText(final.tagReopenReason)), `Invalid tag adjudication for Q${number}.`);
      adjudicatedTags++;
    } else if (tagConflict) {
      unresolved.push({ ...issue, kind: 'tag', a: { tag: a.tag, concept: a.concept }, b: { tag: b.tag, concept: b.concept } });
    }
    classifications.push({ questionId, tag });
    const normalized = Object.fromEntries(layouts.map(layout => [layout, []]));
    for (const viewId of THEMATIC_TARGETS) {
      const reviews = [normalizeReview(a.views[viewId], first.reviewerId, 'pdf'), normalizeReview(b.views[viewId], second.reviewerId, 'pdf')];
      const reasons = comparisonReasons(reviews, viewId, availableLeaves, tag === 'Static');
      const override = finalViews[viewId];
      const overrideReviewerId = override && (Object.hasOwn(override, 'reviewerId') ? override.reviewerId : adjudication.reviewerId);
      if (override) {
        checkedReview(override, `adjudication Q${number} ${viewId}`, true);
        assert.ok(independentAdjudicator(overrideReviewerId), `Q${number} ${viewId} adjudication requires an independent third identity.`);
        assert.ok(reasons.length || hasText(override.reopenReason), `Adjudicating an agreed Q${number} ${viewId} requires a reopening reason.`);
        adjudicatedViews++;
      } else if (reasons.length) {
        unresolved.push({ ...issue, kind: 'view', viewId, reasons, a: a.views[viewId], b: b.views[viewId] });
      }
      for (const layout of layouts) {
        const result = override ? normalizeReview(override, overrideReviewerId, layout) : reviews[0];
        if (override) for (const placement of result.placements) {
          assert.ok(availableLeaves[layout].get(viewId).has(placement.leafId), `Unavailable final ${layout} leaf for Q${number} ${viewId}: ${placement.leafId}.`);
          assert.ok(tag !== 'Static' || !isCurrentEvents(placement.leafId), `A Static decision cannot place Q${number} in Current Events.`);
        }
        normalized[layout].push({ viewId, reviews, ...(override ? { adjudication: result } : {}) });
      }
    }
    for (const layout of layouts) evidence[layout].questions.push({ ...row, classificationTag: tag, decisions: normalized[layout] });
  }

  const report = { paperId: paper.paperId, revision, sourceSlots: source.rows.length, reviewedViewPairs: source.rows.length * THEMATIC_TARGETS.length,
    adjudicatedViews, adjudicatedTags, unresolved,
  };
  if (unresolved.length) return { report };

  const verifierOptions = { adjudicateUnavailableProposals: true };
  const release = buildThematicPlacementRelease({ revision, officialEvidence: evidence.pdf, officialBaseline: baselines.pdf,
    legacyEvidence: evidence.legacy, legacyBaseline: baselines.legacy,
  }, verifierOptions);
  const publishedById = Map.groupBy(release.placements.filter(row => row.primaryLeafId), row => row.questionId);
  release.sourceClassifications = classifications.map(({ questionId, tag }) => {
    const views = publishedById.get(questionId) ?? [];
    const scope = views.some(row => row.target === 'CSE') ? 'prelims' : views.length ? 'defence-only' : 'original-paper-only';
    return { questionId, scope, tag };
  });
  const approvedPdf = verifyThematicEvidence({ ...evidence.pdf, leaves: baselines.pdf.leaves }, { ...verifierOptions, requirePaperScope: true });
  report.approvedMemberships = approvedPdf.approved.length;
  report.placementRows = release.placements.length;
  return { report, release, evidence: { paperId: paper.paperId, revision, reviews: [first, second], adjudication: adjudication ?? null, normalized: evidence,
    previousMemberships: Object.fromEntries(layouts.map(layout => [layout, baselines[layout].runtime])) },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      'Usage: node --import tsx scripts/build-cse-2025-csat-thematic-release.mjs [--write | --check] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]');
    const sourceVerifier = fileURLToPath(new URL('build-cse-csat-official-paper.mjs', import.meta.url));
    execFileSync(process.execPath, [sourceVerifier, '2025', '--check'], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'ignore', 'inherit'] });
    const result = buildCse2025CsatThematicRelease(...positionals.map(readJson));
    process.stdout.write(JSON.stringify(result.report, null, 2) + '\n');
    if (!result.release) process.exitCode = 2;
    else if (values.write || values.check) {
      if (values.evidence) writeFileSync(values.evidence, JSON.stringify(result.evidence, null, 2) + '\n', { flag: 'wx' });
      writeThematicPlacementRelease(result.release, { checkOnly: values.check });
    }
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
