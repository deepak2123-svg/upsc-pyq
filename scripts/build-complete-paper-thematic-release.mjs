import assert from 'node:assert/strict';
import released from '../content/thematic-placement-releases.json' with { type: 'json' };
import { getPreparationInventory } from '../lib/preparation-catalog.ts';
import { PDF_GS_VERSION } from '../lib/prelims-pdf-projection.ts';
import { PREPARATION_EXAMS } from '../lib/preparation-exams.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { applyThematicPlacementReleases, beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildThematicPlacementRelease } from './build-thematic-placement-release.mjs';
import { THEMATIC_TARGETS, verifyThematicEvidence } from './verify-thematic-coverage.mjs';

const layouts = ['pdf', 'legacy'];
const tags = new Set(['Static', 'Event-based']);
const confidences = new Set(['high', 'medium', 'low']);
const decisions = new Set(['approved', 'no-fit', 'gap']);
const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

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
    assert.ok(hasText(id) || (isRecord(id) && Object.keys(id).length === 2 && layouts.every(layout => hasText(id[layout]))),
      `Missing or invalid ${key} in ${label}.`);
  }
}

function reviewPacket(packet, expectedId, paperId, sourceByNumber, withdrawn) {
  assert.equal(packet?.paperId, paperId);
  assert.equal(packet.reviewerId, expectedId, `Expected independent identity ${expectedId}.`);
  const rows = bySourceRow(packet.rows, sourceByNumber, expectedId);
  assert.deepEqual([...rows.keys()].sort((a, b) => a - b), [...sourceByNumber.keys()], `Incomplete ${expectedId} coverage.`);
  for (const [number, row] of rows) {
    if (withdrawn.has(number)) {
      assert.ok(row.disposition === 'withdrawn' && hasText(row.rationale) && row.views == null,
        `Expected an explicit withdrawal with rationale and no placements for Q${number} by ${expectedId}.`);
      continue;
    }
    assert.ok(row.disposition === undefined || row.disposition === 'official-final',
      `Incorrect disposition for eligible Q${number} by ${expectedId}.`);
    assert.ok(tags.has(row.tag) && hasText(row.concept) && isRecord(row.views), `Missing concept, timeliness or views for Q${number} by ${expectedId}.`);
    assert.deepEqual(Object.keys(row.views).sort(), [...THEMATIC_TARGETS].sort(), `Incomplete view decisions for Q${number} by ${expectedId}.`);
    for (const [viewId, review] of Object.entries(row.views)) checkedReview(review, `${expectedId} Q${number} ${viewId}`);
  }
  return rows;
}

function baselineFor(layout, ids, revision, exam) {
  const priorEnv = process.env.UPSC_PDF_GS_PREVIEW;
  const index = released.releases.findIndex(row => row.revision === revision);
  // A separate array keeps the exact pre-merge leaf IDs on creation and recheck.
  const priorReleases = released.releases.slice(0, index < 0 ? released.releases.length : index);
  process.env.UPSC_PDF_GS_PREVIEW = layout === 'pdf' ? '1' : '0';
  try {
    const leaves = [], runtime = [], subjectByLeaf = new Map();
    for (const target of PREPARATION_EXAMS) {
      const initial = beforeThematicPlacementReleases(getPreparationInventory(target));
      const inventory = applyThematicPlacementReleases(initial, catalogue, layout === 'pdf' ? PDF_GS_VERSION : undefined, priorReleases);
      for (const view of inventory.preparationViews) for (const node of inventory.nodes) {
        if (node.kind !== 'subtopic' || node.legacyOnly || !view.subjectIds.includes(node.subjectId)) continue;
        leaves.push({ viewId: view.id, leafId: node.id });
        subjectByLeaf.set(node.id, node.subjectId);
        for (const questionId of node.questionIdsByExam[exam].filter(id => ids.has(id))) {
          runtime.push({ questionId, viewId: view.id, leafId: node.id, exam: exam, year: inventory.questionYearsById[questionId] });
        }
      }
    }
    return { leaves, runtime, subjectByLeaf };
  } finally {
    if (priorEnv === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = priorEnv;
  }
}

function normalizeReview(review, reviewerId, layout, sharedLegacyLeaves) {
  const placements = [['primary', review.primaryLeafId], ['additional', review.additionalLeafId]]
    .filter(([, id]) => id != null)
    .map(([role, id]) => {
      if (isRecord(id)) return { role, leafId: id[layout] };
      // A projected leaf keeps the exact registered legacy ID after its PDF topic path.
      // Editorial leaves have no such identity and require a semantic decision for both layouts.
      const projectionOffset = sharedLegacyLeaves && id.startsWith('pdf-gs:') ? id.lastIndexOf('/subtopic:') : -1;
      const canonicalId = projectionOffset < 0 ? undefined : id.slice(projectionOffset + 1);
      return { role, leafId: canonicalId && sharedLegacyLeaves.has(canonicalId) ? canonicalId : id };
    });
  const { decision, confidence, rationale, competingRationale } = review;
  return { reviewerId, decision, confidence, rationale, placements, ...(competingRationale ? { competingRationale } : {}) };
}

function isCurrentEvents(leafId) {
  return leafId.startsWith('pdf-gs:current-events/') || leafId.startsWith('subtopic:current-affairs:');
}

function comparisonReasons(reviewsByLayout, viewId, availableLeaves, tag) {
  const reasons = [];
  const reviews = reviewsByLayout.pdf;
  if (layouts.some(layout => {
    const [a, b] = reviewsByLayout[layout];
    return a.decision !== b.decision || !isDeepEqualPlacements(a.placements, b.placements);
  })) reasons.push('different decision or leaf');
  if (reviews.some(row => row.confidence !== 'high')) reasons.push('below high confidence');
  if (reviews.some(row => row.decision === 'gap')) reasons.push('taxonomy gap');
  for (const layout of layouts) for (const leafId of new Set(reviewsByLayout[layout].flatMap(row => row.placements.map(placement => placement.leafId)))) {
    if (!availableLeaves[layout].get(viewId).has(leafId)) reasons.push(`unavailable in ${layout}: ${leafId}`);
  }
  if (tag === 'Static' && layouts.some(layout => reviewsByLayout[layout].some(row => row.placements.some(p => isCurrentEvents(p.leafId))))) {
    reasons.push('Static question proposed for Current Events');
  }
  return reasons;
}

function isDeepEqualPlacements(first, second) {
  return first.length === second.length && first.every((row, index) => row.leafId === second[index].leafId && row.role === second[index].role);
}

function repeatedRationales(rows) {
  const uses = new Map();
  for (const row of rows.values()) for (const item of Object.values(row.views ?? {})) {
    if (item.decision !== 'approved') continue;
    const key = item.rationale.trim().toLowerCase().replace(/\s+/g, ' ');
    const numbers = uses.get(key) ?? new Set();
    numbers.add(row.number);
    uses.set(key, numbers);
  }
  return new Set([...uses].filter(([, numbers]) => numbers.size > 1).map(([rationale]) => rationale));
}

function eventBasis(row, view) {
  return view?.eventBasis ?? row?.eventBasis;
}

function strictReasons(reviewsByLayout, baselines, rows, viewId, repeated) {
  const reasons = new Set();
  for (const layout of layouts) {
    for (const [index, review] of reviewsByLayout[layout].entries()) {
      const item = rows[index].views[viewId];
      if (item.decision === 'approved' && repeated[index].has(item.rationale.trim().toLowerCase().replace(/\s+/g, ' '))) {
        reasons.add('same approved rationale used for different questions');
      }
      const subjects = new Set(review.placements.map(({ leafId }) => baselines[layout].subjectByLeaf.get(leafId)).filter(Boolean));
      if (subjects.size > 1) reasons.add('additional placement crosses subjects');
      if (review.placements.some(({ leafId }) => isCurrentEvents(leafId)) && !hasText(eventBasis(rows[index], item))) {
        reasons.add('Current Events proposal lacks specific event basis');
      }
    }
  }
  return reasons;
}

export function buildCompletePaperThematicRelease({
  paperId, exam, revision, source, reviewerIds, strictReview = false, equivalentProjectedLeaves = false,
}, first, second, adjudication) {
  const sourceByNumber = new Map(source.rows.map(row => [row.number, row]));
  const withdrawn = new Set(source.papers.flatMap(paper => paper.questionSlots)
    .filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number));
  assert.ok(typeof reviewerIds[0] === 'string' && typeof reviewerIds[1] === 'string'
    && reviewerIds[0].trim().toLowerCase() !== reviewerIds[1].trim().toLowerCase(), 'Expected distinct reviewer identities.');
  const reviewA = reviewPacket(first, reviewerIds[0], paperId, sourceByNumber, withdrawn);
  const reviewB = reviewPacket(second, reviewerIds[1], paperId, sourceByNumber, withdrawn);
  const repeated = strictReview ? [repeatedRationales(reviewA), repeatedRationales(reviewB)] : [];
  const independentAdjudicator = reviewerId => hasText(reviewerId)
    && ![first, second].some(review => review.reviewerId.trim().toLowerCase() === reviewerId.trim().toLowerCase());
  if (adjudication) {
    assert.equal(adjudication.paperId, paperId);
    assert.ok(independentAdjudicator(adjudication.reviewerId), 'Adjudication requires an independent third identity.');
  }
  const finals = adjudication ? bySourceRow(adjudication.questions, sourceByNumber, 'adjudication') : new Map();
  const ids = new Set(source.rows.map(row => row.questionId));
  const baselines = Object.fromEntries(layouts.map(layout => [layout, baselineFor(layout, ids, revision, exam)]));
  const availableLeaves = Object.fromEntries(layouts.map(layout => [layout, new Map(THEMATIC_TARGETS.map(view =>
    [view, new Set(baselines[layout].leaves.filter(leaf => leaf.viewId === view).map(leaf => leaf.leafId))]))]));
  const evidence = Object.fromEntries(layouts.map(layout => [layout, { expectedPaperIds: [paperId], papers: source.papers, questions: [] }]));
  const unresolved = [];
  const classifications = [];
  let adjudicatedViews = 0;
  let adjudicatedTags = 0;

  for (const row of source.rows) {
    const { number, questionId, expectedSourceTextHash: sourceTextHash } = row;
    const a = reviewA.get(number), b = reviewB.get(number), final = finals.get(number);
    if (withdrawn.has(number)) {
      assert.ok(!final, `Cannot adjudicate placements for withdrawn Q${number}.`);
      continue;
    }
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
    const metadata = {};
    if (tag === 'Event-based') for (const field of ['eventDate', 'eventPeriod']) {
      const value = final?.[field] ?? (a[field] === b[field] ? a[field] : undefined);
      if (value !== undefined) {
        assert.ok(hasText(value), `Invalid ${field} for Q${number}.`);
        metadata[field] = value;
      }
    }
    classifications.push({ questionId, tag, ...metadata });
    const normalized = Object.fromEntries(layouts.map(layout => [layout, []]));
    for (const viewId of THEMATIC_TARGETS) {
      const reviewsByLayout = Object.fromEntries(layouts.map(layout => {
        const canonical = layout === 'legacy' && equivalentProjectedLeaves ? availableLeaves.legacy.get(viewId) : undefined;
        return [layout, [normalizeReview(a.views[viewId], first.reviewerId, layout, canonical),
          normalizeReview(b.views[viewId], second.reviewerId, layout, canonical)]];
      }));
      const reasons = comparisonReasons(reviewsByLayout, viewId, availableLeaves, tag);
      if (strictReview) reasons.push(...strictReasons(reviewsByLayout, baselines, [a, b], viewId, repeated));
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
        const reviews = reviewsByLayout[layout];
        const canonical = layout === 'legacy' && equivalentProjectedLeaves ? availableLeaves.legacy.get(viewId) : undefined;
        const result = override ? normalizeReview(override, overrideReviewerId, layout, canonical) : reviews[0];
        if (override) for (const placement of result.placements) {
          assert.ok(availableLeaves[layout].get(viewId).has(placement.leafId), `Unavailable final ${layout} leaf for Q${number} ${viewId}: ${placement.leafId}.`);
          assert.ok(tag !== 'Static' || !isCurrentEvents(placement.leafId), `A Static decision cannot place Q${number} in Current Events.`);
          if (strictReview && isCurrentEvents(placement.leafId)) {
            assert.ok(tag === 'Event-based' && (hasText(eventBasis(final, override))
              || [a, b].every(row => hasText(eventBasis(row, row.views[viewId])))),
            `A final Current Events decision needs a specific event basis for Q${number} ${viewId}.`);
          }
        }
        normalized[layout].push({ viewId, reviews, ...(override ? { adjudication: result } : {}) });
      }
    }
    for (const layout of layouts) evidence[layout].questions.push({ ...row, classificationTag: tag, ...metadata, decisions: normalized[layout] });
  }

  const report = { paperId, revision, sourceSlots: source.rows.length, reviewedViewPairs: (source.rows.length - withdrawn.size) * THEMATIC_TARGETS.length,
    ...(withdrawn.size ? { withdrawnSlots: withdrawn.size } : {}),
    adjudicatedViews, adjudicatedTags, unresolved,
  };
  if (unresolved.length) return { report };

  const verifierOptions = { adjudicateUnavailableProposals: true };
  const release = buildThematicPlacementRelease({ revision, officialEvidence: evidence.pdf, officialBaseline: baselines.pdf,
    legacyEvidence: evidence.legacy, legacyBaseline: baselines.legacy,
  }, verifierOptions);
  const publishedById = Map.groupBy(release.placements.filter(row => row.primaryLeafId), row => row.questionId);
  release.sourceClassifications = classifications.map(({ questionId, tag, ...eventMetadata }) => {
    const views = publishedById.get(questionId) ?? [];
    const scope = views.some(row => row.target === 'CSE') ? 'prelims' : views.length ? 'defence-only' : 'original-paper-only';
    return { questionId, scope, tag, ...eventMetadata };
  });
  const approvedPdf = verifyThematicEvidence({ ...evidence.pdf, leaves: baselines.pdf.leaves }, { ...verifierOptions, requirePaperScope: true });
  report.approvedMemberships = approvedPdf.approved.length;
  report.placementRows = release.placements.length;
  return { report, release, evidence: { paperId, revision, reviews: [first, second], adjudication: adjudication ?? null, normalized: evidence,
    previousMemberships: Object.fromEntries(layouts.map(layout => [layout, baselines[layout].runtime])) },
  };
}
