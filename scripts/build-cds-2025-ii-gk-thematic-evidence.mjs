import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildCds2025IiGkSourceRoster, readArchivedCds2025IiGkTranscript } from './build-cds-2025-ii-gk-review-packet.mjs';
import { compareThematicReviews, loadReview } from './compare-thematic-reviews.mjs';
import { THEMATIC_TARGETS, verifyThematicEvidence } from './verify-thematic-coverage.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const tuple = (number, viewId) => JSON.stringify([number, viewId]);
const asPlacements = placements => placements.map(text => {
  const separator = text.indexOf(':');
  return { role: text.slice(0, separator), leafId: text.slice(separator + 1) };
});

function shrinkflationBoundary(first, second) {
  assert.notEqual(first.reviewerId, second.reviewerId, 'Boundary reviewers must be distinct');
  const expected = new Set(first.firstBoundaryRead.questionIds);
  assert.equal(expected.size, first.firstBoundaryRead.questionIds.length);
  assert.deepEqual(new Set(second.rows.map(row => row.questionId)), expected);
  assert.equal(second.rows.length, expected.size, 'Repeated boundary review');
  const matching = second.rows.filter(row => row.outcome === 'fits-proposed-leaf');
  assert.deepEqual(matching.map(row => row.questionId), first.firstBoundaryRead.proposedNewLeafQuestionIds);
  assert.deepEqual(matching.map(row => row.questionId), [first.trigger.questionId]);
  assert.ok(second.rows.every(row => row.outcome === 'fits-proposed-leaf' || row.outcome === 'outside-proposed-leaf'));
  assert.equal(first.layouts.pdf.proposedLeafId, second.proposedLeaf.leafIds.pdf);
  return first.trigger.viewIds.map(viewId => ({
    number: 73, viewId, reviewerId: second.reviewerId,
    decision: 'approved', confidence: 'high',
    placements: [{ leafId: second.proposedLeaf.leafIds.pdf, role: 'primary' }],
    rationale: matching[0].rationale,
    competingRationale: 'The question contrasts a smaller quantity with the same sticker price. It requires neither index construction nor a cause of aggregate inflation.',
  }));
}

function institutesBoundary(first, second, firstBytes) {
  assert.notEqual(first.reviewerId, second.reviewerId, 'Boundary reviewers must be distinct');
  assert.equal(second.firstReviewSha256, hash(firstBytes), 'The first boundary review has changed');
  const outcomes = rows => new Map(rows.map(row => [row.questionId, row.matchesNarrowedDefinition]));
  assert.equal(first.rows.length, outcomes(first.rows).size, 'Repeated first boundary review');
  assert.equal(second.rows.length, outcomes(second.rows).size, 'Repeated second boundary review');
  assert.deepEqual(outcomes(first.rows), outcomes(second.rows));
  const matching = second.rows.filter(row => row.matchesNarrowedDefinition);
  assert.deepEqual(matching.map(row => row.questionId), ['cds-2025-ii-gk-016']);
  assert.deepEqual(second.proposedLeaf.viewIds, first.narrowerDefinition.applicableViews);
  assert.equal(second.proposedLeaf.leafIds.pdf, first.narrowerDefinition.proposedLayouts.pdf.leaf.id);
  return second.proposedLeaf.viewIds.map(viewId => ({
    number: 16, viewId, reviewerId: second.reviewerId,
    decision: 'approved', confidence: 'high',
    placements: [{ leafId: second.proposedLeaf.leafIds.pdf, role: 'primary' }],
    rationale: matching[0].rationale,
    competingRationale: 'The associations depend on each institute’s location. Neither civil-service organisation nor specialised heritage institutes cover the three pairs.',
  }));
}

function agreedBoundary({ number, proposal, firstRows, firstReviewer, second, firstOutcome, secondOutcome, viewIds, leafId, competingRationale }) {
  assert.notEqual(firstReviewer, second.reviewerId, 'Boundary reviewers must be distinct');
  const secondRows = new Map(second.rows.map(row => [row.questionId, row]));
  assert.equal(secondRows.size, second.rows.length, 'Repeated second boundary review');
  const expected = new Set([proposal, ...firstRows.map(row => row.questionId)]);
  assert.deepEqual(new Set(secondRows.keys()), expected);
  assert.equal(expected.size - Number(!firstRows.some(row => row.questionId === proposal)), firstRows.length, 'Repeated first boundary review');
  for (const row of firstRows) assert.equal(firstOutcome(row), secondOutcome(secondRows.get(row.questionId)));
  const matching = second.rows.filter(secondOutcome);
  assert.deepEqual(matching.map(row => row.questionId), [proposal]);
  return viewIds.map(viewId => ({
    number, viewId, reviewerId: second.reviewerId, decision: 'approved', confidence: 'high',
    placements: [{ leafId, role: 'primary' }], rationale: matching[0].rationale, competingRationale,
  }));
}

function adjudicatedLateBoundary({ proposal, first, second, adjudication, secondOutcome, competingRationale }) {
  const { number, questionId, proposalViewIds, pdf } = proposal;
  const earlier = first.proposals.find(row => row.number === number).rows;
  const later = new Map(second.rows.map(row => [row.questionId, row]));
  assert.equal(later.size, second.rows.length, 'Repeated boundary review');
  assert.deepEqual(new Set(later.keys()), new Set([questionId, ...earlier.map(row => row.questionId)]));
  assert.equal(earlier.length + 1, later.size);
  assert.equal(new Set([first.reviewerId, second.reviewerId, adjudication.reviewerId]).size, 3);
  const reviewed = adjudication.rows.filter(row => row.number === number);
  const disagreements = earlier.filter(row => row.outcome !== secondOutcome(later.get(row.questionId)));
  assert.deepEqual(reviewed.map(row => row.questionId).sort(), disagreements.map(row => row.questionId).sort());
  for (const row of reviewed) {
    assert.equal(row.decision, secondOutcome(later.get(row.questionId)));
    assert.ok(row.rationale && row.competingRationale);
  }
  const pilot = later.get(questionId);
  assert.equal(secondOutcome(pilot), 'fits-proposed-leaf');
  return proposalViewIds.map(viewId => ({
    number, viewId, reviewerId: second.reviewerId, decision: 'approved', confidence: 'high',
    placements: [{ leafId: pdf.leafId, role: 'primary' }], rationale: pilot.rationale, competingRationale,
  }));
}

function readReopenResolutions(registry, source, questions, reopened, earlierReviewerIds) {
  const resolutions = new Map();
  if (!registry) return resolutions;
  assert.equal(registry.version, 1);
  assert.equal(registry.paperId, source.paperId);
  assert.equal(registry.sourcePdfSha256, source.sourceIdentity.questionPaperSha256);
  assert.match(registry.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
  const cases = new Map(reopened.map(row => [row.number, row]));
  for (const row of registry.rows) {
    const { number, reviews, legacyLeafIds, classificationTag, eventDate, eventSources } = row;
    const original = cases.get(number);
    const question = questions[number - 1];
    assert.ok(original && !resolutions.has(number), 'Unexpected or repeated reopening resolution: ' + number);
    assert.deepEqual([row.expectedSourceTextHash, row.expectedOptionsHash, row.expectedAnswerHash, original.sourcePdfPage],
      [question.sourceTextHash, question.optionsHash, question.answerHash, question.sourcePdfPage], 'Reopened question evidence changed: ' + number);
    assert.equal(classificationTag, original.classificationTag);
    if (classificationTag === 'Event-based') {
      assert.equal(eventDate, original.eventDate);
      assert.match(eventDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(eventSources?.length && eventSources.every(evidence => evidence.url.startsWith('https://') && evidence.locator && evidence.finding));
    } else {
      assert.equal(classificationTag, 'Static');
      assert.equal(eventDate, undefined, 'Static question cannot have an event date');
    }
    assert.ok(row.competingRationale?.trim(), 'Missing competing rationale: ' + number);
    assert.equal(reviews.length, 2, 'Reopening requires two fresh reviews');
    const reviewerIds = reviews.map(review => review.reviewerId.trim().toLowerCase());
    assert.equal(new Set([...earlierReviewerIds, ...reviewerIds]).size,
      earlierReviewerIds.length + 2, 'Reopening reviewers must be distinct from each other and the original reviewers');
    for (const review of reviews) assert.ok(review.method?.trim() && review.rationale?.trim() && review.confidence === 'high');
    const primaryLeafIds = reviews[0].primaryLeafIds;
    assert.deepEqual(primaryLeafIds, reviews[1].primaryLeafIds, 'Reopened reviews disagree: ' + number);
    assert.ok(original.affectedViews.every(viewId => Object.hasOwn(primaryLeafIds, viewId)), 'Incomplete reopened view review');
    assert.ok(Object.keys(primaryLeafIds).every(viewId => THEMATIC_TARGETS.includes(viewId)));
    assert.deepEqual(Object.keys(legacyLeafIds).sort(), Object.keys(primaryLeafIds).filter(viewId => primaryLeafIds[viewId] !== null).sort());
    assert.ok(Object.values(legacyLeafIds).every(leafId => typeof leafId === 'string' && leafId.startsWith('subtopic:')));
    resolutions.set(number, { ...row, primaryLeafIds, reviewedAt: registry.reviewedAt });
  }
  return resolutions;
}

function applyReopenResolution(viewId, historicalDecision, reopenReason, resolution) {
  if (!resolution || !Object.hasOwn(resolution.primaryLeafIds, viewId)) {
    return { viewId, ...historicalDecision, ...(reopenReason ? { reopenReason } : {}) };
  }
  const leafId = resolution.primaryLeafIds[viewId];
  assert.ok(leafId === null || typeof leafId === 'string' && leafId.trim(), 'Invalid reopened placement: ' + viewId);
  const decision = leafId === null ? 'no-fit' : 'approved';
  const placements = leafId === null ? [] : [{ leafId, role: 'primary' }];
  if (!reopenReason) {
    const { adjudication, reviews } = historicalDecision;
    for (const existing of adjudication ? [adjudication] : reviews) {
      assert.deepEqual({ decision: existing.decision, placements: existing.placements }, { decision, placements },
        'Resolution cannot replace a decision that was not reopened: ' + viewId);
    }
    return { viewId, ...historicalDecision };
  }
  return {
    viewId,
    reviews: resolution.reviews.map(({ reviewerId, method, rationale, confidence }) =>
      ({ reviewerId, method, rationale, confidence, decision, placements })),
    legacyPrimaryLeafId: resolution.legacyLeafIds[viewId] ?? null,
    reopening: {
      reason: reopenReason,
      reviewedAt: resolution.reviewedAt,
      competingRationale: resolution.competingRationale,
      historicalDecision,
    },
  };
}

function validatedTimeliness(paperId, questions, { first, second, adjudication }) {
  const sources = new Map(questions.map(question => [question.questionNumber, question]));
  const ledgers = [first, second, adjudication];
  for (const record of ledgers) {
    assert.equal(record.paperId, paperId);
    assert.ok(record.reviewerId?.trim(), 'Timeliness reviewer identity is required');
  }
  assert.equal(new Set(ledgers.map(record => record.reviewerId.trim().toLowerCase())).size, 3, 'Timeliness reviewers must be distinct');
  const reviewedRows = ledgers.map((record, index) => {
    const rows = record.rows ?? record.records;
    const mapped = new Map(rows.map(row => [row.number, row]));
    assert.equal(mapped.size, rows.length, 'Repeated timeliness decision');
    if (index < 2) assert.equal(mapped.size, sources.size, 'Incomplete timeliness review');
    for (const [number, row] of mapped) {
      const source = sources.get(number);
      assert.ok(source && row.sourceTextHash === source.sourceTextHash, 'Timeliness source changed for ' + number);
      if (row.optionsHash) assert.equal(row.optionsHash, source.optionsHash, 'Timeliness option order changed for ' + number);
      if (row.questionId) assert.equal(row.questionId, source.id);
      assert.ok(['Static', 'Event-based'].includes(row.classificationTag) && row.rationale?.trim(), 'Invalid timeliness decision for ' + number);
    }
    return mapped;
  });
  const [left, right, deciding] = reviewedRows;
  const disagreements = [...sources.keys()].filter(number => left.get(number).classificationTag !== right.get(number).classificationTag);
  assert.deepEqual([...deciding.keys()].sort((a, b) => a - b), disagreements, 'Timeliness adjudication must cover each disagreement');
  return new Map([...sources.keys()].map(number => {
    const decision = deciding.get(number) ?? left.get(number);
    if (deciding.has(number)) assert.ok(decision.competingRationale?.trim(), 'Competing timeliness tag was not considered for ' + number);
    const { classificationTag, eventDate, eventPeriod, eventSources } = decision;
    if (classificationTag === 'Event-based') {
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(eventDate ?? '') || eventPeriod?.trim(), 'Missing dated event or reporting period for ' + number);
      assert.ok(eventSources?.length && eventSources.every(url => /^https:\/\//.test(url)), 'Missing event evidence for ' + number);
    } else {
      assert.ok(!eventDate && !eventPeriod, 'An event date or period was applied to a Static question');
    }
    return [number, {
      classificationTag, ...(eventDate ? { eventDate } : {}), ...(eventPeriod ? { eventPeriod } : {}),
      ...(eventSources ? { eventSources: eventSources.map(url => ({ url })) } : {}),
      timelinessReviews: [left, right].map((review, index) => ({ reviewerId: ledgers[index].reviewerId, ...review.get(number) })),
      ...(deciding.has(number) ? { timelinessAdjudication: { reviewerId: adjudication.reviewerId, ...decision } } : {}),
    }];
  }));
}

function staticPlacementCorrections(ledger, source, questions, timing, leaves) {
  const corrections = new Map();
  if (!ledger) return corrections;
  const { paperId, sourcePdfSha256, classificationTag, reviewedOn, reviewers, adjudicatorId, rows } = ledger;
  assert.equal(paperId, source.paperId);
  assert.equal(sourcePdfSha256, source.sourceIdentity.questionPaperSha256);
  assert.equal(classificationTag, 'Static');
  assert.match(reviewedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(reviewers.length, 2);
  const identities = [adjudicatorId, ...reviewers.map(review => review.reviewerId)];
  assert.ok(identities.every(id => id?.trim()) && new Set(identities.map(id => id.trim().toLowerCase())).size === 3,
    'Static corrections require two distinct reviewers and a separate adjudicator');
  assert.ok(reviewers.every(review => review.method?.trim()));
  const views = ['nda-gs', 'cds-gk', 'cse-gs'];
  const available = new Set(leaves.map(({ viewId, leafId }) => tuple(viewId, leafId)));
  function byView(groups) {
    const mapped = new Map(groups.flatMap(group => group.viewIds.map(viewId => [viewId, group])));
    assert.equal(mapped.size, groups.flatMap(group => group.viewIds).length, 'Repeated Static correction view');
    assert.deepEqual([...mapped.keys()].sort(), [...views].sort(), 'Missing Static correction view');
    for (const group of groups) {
      assert.ok(group.rationale?.trim());
      const { placements } = group;
      assert.ok(placements.length <= 2 && placements.every(({ pdfLeafId, legacyLeafId, role }) =>
        pdfLeafId.startsWith('pdf-gs:') && legacyLeafId.startsWith('subtopic:') && ['primary', 'additional'].includes(role)));
      assert.equal(placements.filter(item => item.role === 'primary').length, Number(placements.length > 0));
      assert.equal(new Set(placements.map(item => item.pdfLeafId)).size, placements.length);
      assert.equal(new Set(placements.map(item => item.legacyLeafId)).size, placements.length);
    }
    return mapped;
  }
  for (const row of rows) {
    const { number, expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash, reviewProposals, adjudication } = row;
    const question = questions[number - 1];
    assert.ok(question && !corrections.has(number), 'Unknown or repeated Static correction: ' + number);
    assert.deepEqual([expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash],
      [question.sourceTextHash, question.optionsHash, question.answerHash], 'Static correction source evidence changed: ' + number);
    assert.equal(timing?.get(number)?.classificationTag, classificationTag, 'Static correction requires an agreed Static tag: ' + number);
    assert.equal(reviewProposals.length, reviewers.length);
    const proposals = reviewProposals.map(byView);
    const final = byView(adjudication);
    corrections.set(number, new Map(views.map(viewId => {
      const deciding = final.get(viewId);
      assert.ok(deciding.competingRationale?.trim() && deciding.priorPdfLeafIds.length > 0);
      assert.ok(deciding.placements.every(({ pdfLeafId }) => !pdfLeafId.startsWith('pdf-gs:current-events/') && available.has(tuple(viewId, pdfLeafId))),
        'Static correction requires a visible non-Current Events leaf: ' + number + ' in ' + viewId);
      const reviewFor = (proposal, { reviewerId, method }) => {
        const placements = proposal.placements.map(({ pdfLeafId, role }) => ({ leafId: pdfLeafId, role }));
        const ready = placements.every(({ leafId }) => available.has(tuple(viewId, leafId)));
        return { reviewerId, method, rationale: proposal.rationale, confidence: 'high',
          decision: !ready ? 'gap' : placements.length ? 'approved' : 'no-fit', placements: ready ? placements : [] };
      };
      const reviews = proposals.map((proposal, index) => ({ ...reviewers[index], ...proposal.get(viewId) }));
      return [viewId, {
        reviews: reviews.map(review => reviewFor(review, review)),
        adjudication: { ...reviewFor(deciding, { reviewerId: adjudicatorId, method: 'Reviewed both placement proposals and their strongest competing leaves.' }),
          competingRationale: deciding.competingRationale },
        staticPlacementCorrection: { reviewedOn, reviewProposals: reviews, legacyPlacements: deciding.placements.map(({ legacyLeafId, role }) => ({ leafId: legacyLeafId, role })),
          ...(row.sources ? { sources: row.sources } : {}) },
        priorPdfLeafIds: deciding.priorPdfLeafIds,
      }];
    })));
  }
  return corrections;
}

export function buildCds2025IiGkThematicEvidence({ source, archivedBytes, first, second, adjudications, boundaryResolutions = [], reopened = [], reopenResolutions, timeliness, staticPlacements, leaves }) {
  const numbers = Array.from({ length: source.sourceIdentity.expectedSlots }, (_, index) => index + 1);
  const { questions: questionsBySource } = buildCds2025IiGkSourceRoster({ archivedBytes, evidence: source });
  const sourcePdfSha256 = source.sourceIdentity.questionPaperSha256;
  const comparison = compareThematicReviews({ expectedNumbers: numbers, sourcePdfSha256, first, second });
  assert.equal(comparison.questionsCompared, numbers.length, 'Missing reviewer questions');
  const required = new Set(comparison.adjudication.map(row => tuple(row.number, row.viewId)));
  const decisions = new Map();
  for (const group of adjudications) {
    for (const { number, viewId, ...review } of group.rows) {
      assert.ok(numbers.includes(number) && THEMATIC_TARGETS.includes(viewId), 'Unexpected adjudication scope');
      const key = tuple(number, viewId);
      assert.ok(!decisions.has(key), 'Duplicate adjudication for ' + key);
      decisions.set(key, { ...review, reviewerId: group.reviewerId });
    }
  }
  for (const key of required) assert.ok(decisions.has(key), 'Missing adjudication for ' + key);
  for (const { number, viewId, ...resolution } of boundaryResolutions) {
    const key = tuple(number, viewId);
    assert.equal(decisions.get(key)?.decision, 'gap', 'Boundary resolution must close a recorded gap');
    decisions.set(key, resolution);
  }
  const reopenedCases = new Map();
  for (const { number, decision, reason, affectedViews } of reopened) {
    assert.ok(decision === 'reopen' && numbers.includes(number) && reason && affectedViews.length, 'Invalid reopened placement');
    for (const viewId of affectedViews) {
      const key = tuple(number, viewId);
      assert.ok(THEMATIC_TARGETS.includes(viewId) && !reopenedCases.has(key), 'Unknown or repeated reopened placement');
      reopenedCases.set(key, reason);
    }
  }
  const earlierReviewerIds = new Set([first, second, ...adjudications].map(record => record.reviewerId.trim().toLowerCase()));
  const reviewedReopenings = readReopenResolutions(reopenResolutions, source, questionsBySource, reopened, [...earlierReviewerIds]);

  const paperId = source.paperId;
  const timing = timeliness && validatedTimeliness(paperId, questionsBySource, timeliness);
  const staticCorrections = staticPlacementCorrections(staticPlacements, source, questionsBySource, timing, leaves);
  const { exam, year, bookletSeries, questionPaperUrl } = source.sourceIdentity;
  const { url: answerKeyUrl, sha256: answerKeySha256 } = source.answerKey;
  const reviewerRows = [first, second].map(reviewer => {
    const rows = loadReview(reviewer, new Set(numbers));
    return { reviewerId: reviewer.reviewerId, rows };
  });
  const evidence = {
    expectedPaperIds: [paperId],
    sourcePdfSha256,
    answerKeySha256,
    leaves,
    papers: [{
      paperId, exam, year, expectedQuestionNumbers: numbers,
      questionSlots: questionsBySource.map(question => ({
        number: question.questionNumber,
        questionId: question.id,
        disposition: 'official-final',
        evidence: `Series ${bookletSeries} official question PDF, page ${question.sourcePdfPage} (${questionPaperUrl}). Verified final key (${answerKeyUrl}), cell ${question.questionNumber}, option ${question.acceptedAnswers[0]}.`,
      })),
    }],
    questions: questionsBySource.map(question => {
      const resolution = reviewedReopenings.get(question.questionNumber);
      const tag = timing?.get(question.questionNumber);
      const eventSources = [...new Map([...(tag?.eventSources ?? []), ...(resolution?.eventSources ?? [])]
        .map(reference => [reference.url, reference])).values()];
      if (resolution && tag) {
        assert.equal(tag.classificationTag, resolution.classificationTag);
        assert.equal(tag.eventDate, resolution.eventDate);
      }
      return {
        questionId: question.id,
        paperId,
        number: question.questionNumber,
        expectedSourceTextHash: question.sourceTextHash,
        expectedOptionsHash: question.optionsHash,
        expectedAnswerHash: question.answerHash,
        ...(resolution ? {
          classificationTag: resolution.classificationTag,
          ...(resolution.eventDate ? { eventDate: resolution.eventDate } : {}),
        } : {}),
        ...tag,
        ...(eventSources.length ? { eventSources } : {}),
        decisions: THEMATIC_TARGETS.map(viewId => {
          const reviews = reviewerRows.map(({ reviewerId, rows }) => {
            const decision = rows.get(question.questionNumber)[viewId];
            return { ...decision, reviewerId, placements: asPlacements(decision.placements) };
          });
          const key = tuple(question.questionNumber, viewId);
          const adjudication = decisions.get(key);
          const historicalDecision = { reviews, ...(adjudication ? { adjudication } : {}) };
          const correction = staticCorrections.get(question.questionNumber)?.get(viewId);
          if (correction) {
            const { priorPdfLeafIds, staticPlacementCorrection, ...final } = correction;
            const prior = (adjudication ?? reviews[0]).placements.map(({ leafId }) => leafId);
            assert.deepEqual(prior, priorPdfLeafIds, 'Previous Static placement changed: ' + question.questionNumber + ' in ' + viewId);
            assert.ok(!reopenedCases.has(key), 'Two corrections target the same placement');
            return { viewId, ...final, staticPlacementCorrection: { ...staticPlacementCorrection, historicalDecision } };
          }
          return applyReopenResolution(viewId, historicalDecision, reopenedCases.get(key), resolution);
        }),
      };
    }),
  };
  return { evidence, report: verifyThematicEvidence(evidence, { requirePaperScope: true }) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [inventoryFile, outputFile] = process.argv.slice(2);
    assert.ok(inventoryFile && outputFile, 'Usage: node scripts/build-cds-2025-ii-gk-thematic-evidence.mjs INVENTORY.json OUTPUT.json');
    const prefix = '../content/staging/cds-2025-ii-gk-';
    const read = path => JSON.parse(readFileSync(path, 'utf8'));
    const stagedPath = name => new URL(prefix + name + '.json', import.meta.url);
    const staged = name => read(stagedPath(name));
    const source = staged('source-reconciliation');
    const archivedBytes = readArchivedCds2025IiGkTranscript();
    const leaves = read(inventoryFile).leaves;
    const q73 = staged('q73-boundary-review-b');
    const q16 = staged('q16-narrow-boundary-review-b');
    const q10 = staged('q10-boundary-review-a');
    const q118 = staged('q118-boundary-review-b');
    const lateFirst = staged('taxonomy-boundary-review-a-03');
    const lateProposals = staged('taxonomy-boundaries-03');
    const lateAdjudication = staged('late-boundary-adjudication');
    const hasLeaf = leafId => leaves.some(leaf => leaf.leafId === leafId);
    const q16First = readFileSync(stagedPath('q16-narrow-boundary-review-a'));
    const { evidence, report } = buildCds2025IiGkThematicEvidence({
      source, archivedBytes, first: staged('thematic-review-a'), second: staged('thematic-review-b'),
      adjudications: ['01', '02', '03'].map(suffix => staged('adjudication-' + suffix)),
      reopened: staged('reopened-placements').rows,
      reopenResolutions: staged('reopened-resolutions'),
      timeliness: { first: staged('timeliness-review-a'), second: staged('timeliness-review-b'), adjudication: staged('timeliness-adjudication') },
      staticPlacements: staged('static-placement-adjudication'),
      boundaryResolutions: [
        ...(hasLeaf(q73.proposedLeaf.leafIds.pdf) ? shrinkflationBoundary(staged('taxonomy-boundaries-02'), q73) : []),
        ...(hasLeaf(q16.proposedLeaf.leafIds.pdf) ? institutesBoundary(JSON.parse(q16First), q16, q16First) : []),
        ...(hasLeaf(q10.proposedLeaf.leafIds.pdf) ? agreedBoundary({
          number: 10, proposal: q10.verifiedTrigger.questionId, firstRows: q10.rows, firstReviewer: q10.reviewerId,
          second: staged('q10-boundary-review-b'), firstOutcome: row => row.outcome === 'fits-proposed-leaf',
          secondOutcome: row => row.matchesProposedDefinition, viewIds: q10.proposedLeaf.viewIds, leafId: q10.proposedLeaf.leafIds.pdf,
          competingRationale: 'Social reform, agrarian movements and post-independence developments each cover only part of the relative chronology required.',
        }) : []),
        ...(hasLeaf(q118.proposedLeaf.leafIds.pdf) ? agreedBoundary({
          number: 118, proposal: q118.triggerEvidence.questionId, firstRows: lateFirst.proposals.find(row => row.number === 118).rows,
          firstReviewer: lateFirst.reviewerId, second: q118, firstOutcome: row => row.outcome === 'fits-proposed-leaf',
          secondOutcome: row => row.outcome === 'fits-proposed-leaf', viewIds: q118.proposedLeaf.viewIds,
          leafId: q118.proposedLeaf.leafIds.pdf,
          competingRationale: 'The item tests an aggregate credit indicator. It does not require firm creditworthiness or the real-output business cycle.',
        }) : []),
        ...lateProposals.proposals.filter(row => [107, 110].includes(row.number) && hasLeaf(row.pdf.leafId)).flatMap(proposal =>
          adjudicatedLateBoundary({
            proposal, first: lateFirst, second: staged('q' + proposal.number + '-boundary-review-b'), adjudication: lateAdjudication,
            secondOutcome: proposal.number === 107 ? row => row.outcome
              : row => row.matchesProposedDefinition ? 'fits-proposed-leaf' : 'outside-proposed-leaf',
            competingRationale: proposal.number === 107
              ? 'The question identifies who administers four data collections. It requires neither a reported result nor the organisation of development planning.'
              : 'The named text and its author determine the answer. No military exercise, equipment or organisational function is tested.',
          })),
      ],
      leaves,
    });
    writeFileSync(outputFile, JSON.stringify(evidence, null, 2) + '\n');
    console.log(JSON.stringify({ counts: report.counts, errors: report.errors }, null, 2));
    if (report.errors.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
