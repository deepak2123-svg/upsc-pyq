import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { legacyPilotAmendments } from './prelims-cds-2025-ii-gk-legacy-specs.mjs';
import { verifyThematicEvidence } from './verify-thematic-coverage.mjs';

const paperId = 'cds-2025-ii-gk';
const staging = 'content/staging/' + paperId + '-';
const tuple = (...parts) => JSON.stringify(parts);
const digest = data => createHash('sha256').update(data).digest('hex');
const fromRoot = path => new URL('../' + path, import.meta.url);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const readStage = name => {
  const path = staging + name + '.json';
  const bytes = readFileSync(fromRoot(path));
  return { data: JSON.parse(bytes), path, sha256: digest(bytes) };
};
const evidenceRef = ({ path, sha256 }) => ({ path, sha256 });
const roleKey = (questionId, viewId, role, leafId) => tuple(questionId, viewId, role, leafId);
const compareIds = (left, right) => assert.deepEqual([...left].sort(), [...right].sort());
const substantive = value => typeof value === 'string' && value.trim().length > 15;

function indexRows(rows, keyOf) {
  const indexed = new Map(rows.map(row => [keyOf(row), row]));
  assert.equal(indexed.size, rows.length, 'Repeated staged evidence scope');
  return indexed;
}

function validateReferences(references) {
  for (const { path, sha256 } of references) {
    assert.match(path, /^content\/staging\/cds-2025-ii-gk-[a-z0-9-]+\.json$/);
    assert.equal(digest(readFileSync(fromRoot(path))), sha256, 'Legacy review input changed: ' + path);
  }
}

function linkedDecision(number, name, source) {
  const file = readStage(name);
  const { questionId, reviewerId, leafId, expectedSourceTextHash, expectedOptionsHash, viewIds, rationale, competingRationale, evidence } = file.data;
  const question = source.get(questionId);
  assert.ok(question?.questionNumber === number && file.data.paperId === paperId, 'Wrong source for supplemental legacy review');
  assert.equal(expectedSourceTextHash, question.sourceTextHash);
  assert.equal(expectedOptionsHash, question.optionsHash);
  compareIds(viewIds, ['cds-gk', 'cse-gs', 'nda-gs']);
  assert.ok(reviewerId && leafId && substantive(rationale) && substantive(competingRationale) && evidence.length,
    'Incomplete supplemental legacy review');
  validateReferences(evidence);
  return { ...file.data, file };
}

function crosswalkProofs(source) {
  const first = readStage('legacy-crosswalk-review');
  const second = readStage('legacy-crosswalk-review-b');
  assert.equal(second.data.candidateReviewerId, first.data.reviewerId);
  assert.notEqual(second.data.reviewerId, first.data.reviewerId);
  assert.deepEqual(second.data.evidence.candidateArtifact, evidenceRef(first));
  const scopes = row => row.viewIds.map(viewId => roleKey(row.questionId, viewId, row.role, row.pdfLeafId));
  const groups = first.data.manualCheckGroups.filter(row => row.finding === 'conceptCandidates');
  compareIds(groups.flatMap(scopes), second.data.rows.flatMap(scopes));
  const byScope = indexRows(groups.flatMap(row => scopes(row).map(key => ({ ...row, key }))), row => row.key);
  return second.data.rows.flatMap(row => {
    const question = source.get(row.questionId);
    assert.deepEqual([row.number, row.questionSourcePage, row.sourceTextSha256, row.optionsSha256],
      [question.questionNumber, question.sourcePdfPage, question.sourceTextHash, question.optionsHash]);
    if (row.outcome !== 'supported') return [];
    assert.equal(row.confidence, 'high');
    return scopes(row).map(key => {
      const candidate = byScope.get(key);
      assert.ok(candidate.legacyCandidateLeafIds.includes(row.legacyLeafId));
      return { key, leafId: row.legacyLeafId, reviewerId: second.data.reviewerId, rationale: row.rationale,
        competingRationale: candidate.reason, references: [evidenceRef(first), evidenceRef(second)] };
    });
  });
}

function pairedBoundaries(source) {
  const proposals = readStage('legacy-taxonomy-proposals');
  const firstOne = readStage('legacy-boundary-review-01');
  const secondOne = readStage('legacy-boundary-review-01b');
  const firstTwo = readStage('legacy-boundary-review-02');
  const secondTwo = readStage('legacy-boundary-review-02b');
  const firstGcc = readStage('legacy-boundary-review-03');
  const secondGcc = readStage('legacy-gcc-boundary-review-b');
  const q63 = linkedDecision(63, 'legacy-q63-adjudication', source);
  const q68 = linkedDecision(68, 'legacy-q68-review', source);
  const proofs = [];
  const historical = [];
  for (const proposal of proposals.data.proposals) {
    const { proposalId, placementCandidates } = proposal;
    const amendment = legacyPilotAmendments.find(row => row.proposalId === proposalId);
    const gcc = proposalId === 'global-capability-centres';
    const [first, second] = gcc ? [firstGcc, secondGcc]
      : firstOne.data.proposals.some(row => row.proposalId === proposalId) ? [firstOne, secondOne] : [firstTwo, secondTwo];
    assert.notEqual(first.data.reviewerId, second.data.reviewerId);
    for (const { data } of [first, second]) {
      const sha = data.proposalArtifact?.sha256 ?? data.proposalArtifactSha256
        ?? (data.sourceScope?.path === proposals.path ? data.sourceScope.sha256 : undefined);
      assert.equal(sha, proposals.sha256, 'Legacy taxonomy proposal changed after boundary review');
    }
    const proposalRows = file => file.data.proposals.find(row => row.proposalId === proposalId).rows;
    const firstRows = indexRows(gcc ? [...first.data.originalScopeRows, ...first.data.correctedParentScopeRows] : proposalRows(first), row => row.questionId);
    const secondRows = indexRows(gcc ? second.data.rows : proposalRows(second), row => row.questionId);
    compareIds(firstRows.keys(), secondRows.keys());
    if (gcc) assert.equal(second.data.sourceScope.sha256, first.sha256);
    for (const [questionId, a] of firstRows) {
      const b = secondRows.get(questionId);
      if (b.outcome === 'needs-adjudication') assert.equal(questionId, q63.questionId);
      else assert.equal(a.outcome, b.outcome, 'Unresolved legacy boundary disagreement: ' + questionId);
      if (!source.has(questionId) && a.outcome === 'fits-proposed-leaf') {
        const contentHash = a.reviewedTextSha256 ?? a.reviewedContentSha256;
        assert.match(contentHash, /^[a-f0-9]{64}$/);
        assert.equal(contentHash, b.reviewedTextSha256 ?? b.reviewedContentSha256);
        historical.push({ questionId, proposalId, proposedLegacyLeafId: amendment.leaf.id, contentHash,
          reviewerIds: [first.data.reviewerId, second.data.reviewerId] });
      }
    }
    for (const { questionId, viewId, role, pdfLeafId } of placementCandidates) {
      const question = source.get(questionId);
      const a = firstRows.get(questionId);
      const b = secondRows.get(questionId);
      const reviewedDigest = digest(JSON.stringify({ promptLines: question.promptLines, options: question.options }));
      for (const row of [a, b]) {
        assert.equal(row?.outcome, 'fits-proposed-leaf');
        assert.equal(row.reviewedTextSha256 ?? row.reviewedContentSha256, reviewedDigest, 'Legacy boundary source changed: ' + questionId);
        assert.ok(row.confidence === undefined || row.confidence === 'high');
      }
      const deciding = questionId === q63.questionId ? q63 : undefined;
      if (deciding) {
        assert.ok(deciding.viewIds.includes(viewId));
        assert.equal(deciding.leafId, amendment.leaf.id);
        assert.ok(![first.data.reviewerId, second.data.reviewerId].includes(deciding.reviewerId));
      }
      proofs.push({ key: roleKey(questionId, viewId, role, pdfLeafId), leafId: amendment.leaf.id,
        reviewerId: deciding?.reviewerId ?? second.data.reviewerId, rationale: deciding?.rationale ?? b.rationale,
        requiresAdjudication: Boolean(deciding),
        competingRationale: deciding?.competingRationale ?? a.rationale,
        references: [evidenceRef(proposals), evidenceRef(first), evidenceRef(second), ...(deciding ? [evidenceRef(deciding.file)] : [])] });
    }
  }
  const candidate = proposals.data.existingLeafCandidates.find(row => row.questionId === q68.questionId);
  assert.notEqual(proposals.data.reviewerId, q68.reviewerId);
  assert.equal(candidate.legacyCandidateLeafId, q68.leafId);
  assert.equal(candidate.competingLeafId, q68.competingLeafId);
  compareIds(candidate.viewIds, q68.viewIds);
  const previous = readStage('legacy-crosswalk-review');
  const q68Pdf = previous.data.manualCheckGroups.find(row => row.questionId === q68.questionId && row.finding === 'ambiguous');
  for (const viewId of q68.viewIds) proofs.push({ key: roleKey(q68.questionId, viewId, 'primary', q68Pdf.pdfLeafId),
    ...q68, references: [evidenceRef(q68.file), evidenceRef(proposals), evidenceRef(previous)] });
  return { proofs, historical, preserved: secondGcc.data.preservedRoles };
}

function stableLegacyLeaf(leafId) {
  const marker = leafId.indexOf('/subtopic:');
  return marker === -1 ? leafId : leafId.slice(marker + 1);
}

function approvedBoundaryPairs() {
  const prior = readStage('taxonomy-boundaries-03');
  return new Map(prior.data.proposals.map(({ pdf, legacy, proposalViewIds }) => [pdf.leafId, {
    leafId: legacy.leafId, viewIds: proposalViewIds, references: [evidenceRef(prior)],
  }]));
}

const outcomesMatch = (first, second) => first.decision === second.decision
  && tuple(...first.placements.map(p => tuple(p.role, p.leafId)).sort()) === tuple(...second.placements.map(p => tuple(p.role, p.leafId)).sort());

/** Project immutable reviewed concepts to verified legacy leaves and retain the original decisions for audit. */
export function buildCds2025IiGkLegacyEvidence(official, baseline) {
  const roster = readStage('official-paper');
  const source = indexRows(roster.data.questions, row => row.id);
  const originalReport = verifyThematicEvidence(official, { requirePaperScope: true });
  const pending = new Set(official.questions.flatMap(q => q.decisions.filter(row => row.reopenReason)
    .map(row => 'Reopened semantic decision for ' + q.questionId + ' in ' + row.viewId + '.')));
  assert.ok(originalReport.errors.every(error => pending.has(error)), 'PDF evidence has unresolved errors: ' + originalReport.errors.join('; '));
  assert.deepEqual(official.expectedPaperIds, [paperId]);
  assert.equal(official.questions.length, source.size);
  const leaves = indexRows(baseline.leaves, row => tuple(row.viewId, row.leafId));
  const late = approvedBoundaryPairs();
  const { proofs, historical, preserved } = pairedBoundaries(source);
  for (const expected of preserved) {
    assert.ok(originalReport.approved.some(actual => Object.keys(expected).every(key => actual[key] === expected[key])),
      'GCC review requires its independently tested immunisation platform role: ' + expected.viewId);
  }
  const direct = indexRows([...crosswalkProofs(source), ...proofs], row => row.key);
  const staticReference = evidenceRef(readStage('static-placement-adjudication'));
  const projected = [];
  const questions = official.questions.map(question => {
    const candidate = source.get(question.questionId);
    assert.deepEqual([question.number, question.expectedSourceTextHash, question.expectedOptionsHash, question.expectedAnswerHash],
      [candidate.questionNumber, candidate.sourceTextHash, candidate.optionsHash, candidate.answerHash]);
    const decisions = question.decisions.map(row => {
      if (row.staticPlacementCorrection) {
        const { viewId, staticPlacementCorrection: correction } = row;
        const visible = placement => leaves.has(tuple(viewId, placement.leafId));
        const reviews = correction.reviewProposals.map(({ reviewerId, method, rationale, placements }) => {
          const legacy = placements.map(({ legacyLeafId, role }) => ({ leafId: legacyLeafId, role }));
          const available = legacy.every(visible);
          return { reviewerId, method, rationale, confidence: 'high', decision: !available ? 'gap' : legacy.length ? 'approved' : 'no-fit',
            placements: available ? legacy : [] };
        });
        assert.ok(correction.legacyPlacements.every(visible), 'Missing stable legacy leaf: ' + question.questionId + ' in ' + viewId);
        for (const item of correction.legacyPlacements) projected.push({
          questionId: question.questionId, viewId, ...item, references: [staticReference],
          method: 'reviewed-layout-equivalence',
        });
        return { viewId, reviews, sourceReviews: row.reviews, staticPlacementCorrection: correction,
          adjudication: { ...row.adjudication, placements: correction.legacyPlacements } };
      }
      function forRole(placement) {
        const key = roleKey(question.questionId, row.viewId, placement.role, placement.leafId);
        const lateProof = late.get(placement.leafId);
        const proof = direct.get(key) ?? (lateProof?.viewIds.includes(row.viewId) && lateProof);
        const leafId = proof?.leafId ?? stableLegacyLeaf(placement.leafId);
        return { leafId, role: placement.role, proof, visible: leaves.has(tuple(row.viewId, leafId)) };
      }
      function convert(review) {
        const mapped = review.placements.map(forRole);
        const unavailable = mapped.filter(item => !item.visible);
        const conversion = unavailable.length ? { decision: 'gap', placements: [],
          rationale: review.rationale + ' Legacy layout cannot represent the tentative destination: ' + unavailable.map(item => item.leafId).join(', ') + '.' }
          : { placements: mapped.map(({ leafId, role }) => ({ leafId, role })) };
        return { ...review, ...conversion };
      }
      const { viewId, reopenReason } = row;
      const reviews = row.reviews.map(convert);
      const unchanged = { viewId, reviews, sourceReviews: row.reviews };
      if (reopenReason) return { ...unchanged, reopenReason };
      const original = row.adjudication ?? row.reviews[0];
      const expected = original.placements.map(forRole);
      if (row.reopening) {
        assert.deepEqual(expected.map(item => item.leafId), row.legacyPrimaryLeafId ? [row.legacyPrimaryLeafId] : [],
          'Reopened decision disagrees with its approved legacy leaf: ' + question.questionId + ' in ' + viewId);
      }
      const missing = expected.filter(item => !item.visible);
      if (missing.length) return { ...unchanged, reopenReason: 'Legacy leaf missing or unsupported: ' + missing.map(item => item.leafId).join(', ') + '.' };
      const final = convert(original);
      const special = expected.flatMap(item => item.proof?.reviewerId ? [item.proof] : []);
      for (const item of expected) projected.push({ questionId: question.questionId, viewId, leafId: item.leafId, role: item.role,
        references: item.proof?.references ?? [], method: item.proof ? 'reviewed-layout-equivalence' : 'same-stable-leaf' });
      const deciding = special.find(item => item.requiresAdjudication);
      if (!row.adjudication && !deciding && outcomesMatch(reviews[0], reviews[1]) && reviews.every(review => review.confidence === 'high')) return unchanged;
      const explicit = deciding ?? special.find(item => substantive(item.competingRationale));
      const reviewerId = deciding?.reviewerId ?? row.adjudication?.reviewerId ?? explicit?.reviewerId;
      assert.ok(reviewerId && !reviews.some(review => review.reviewerId === reviewerId),
        'Legacy mapping requires a distinct deciding identity for ' + question.questionId + ' in ' + viewId);
      const rationale = explicit?.rationale ? original.rationale + ' ' + explicit.rationale : original.rationale;
      const competingRationale = deciding?.competingRationale ?? row.adjudication?.competingRationale ?? explicit?.competingRationale;
      assert.ok(substantive(competingRationale), 'Missing strongest competing concept for ' + question.questionId + ' in ' + viewId);
      return { ...unchanged, adjudication: { ...final, reviewerId, rationale, competingRationale } };
    });
    return { ...question, decisions };
  });
  const evidence = { ...official, leaves: baseline.leaves, questions, legacyProjection: projected,
    historicalMigrationCandidates: historical };
  return { evidence, report: verifyThematicEvidence(evidence, { requirePaperScope: true }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [officialPath, baselinePath, outputPath, ...extra] = process.argv.slice(2);
    assert.ok(officialPath && baselinePath && outputPath && !extra.length,
      'Usage: node scripts/build-cds-2025-ii-gk-legacy-evidence.mjs PDF-EVIDENCE.json LEGACY-BASELINE.json OUTPUT.json');
    const { evidence, report } = buildCds2025IiGkLegacyEvidence(readJson(officialPath), readJson(baselinePath));
    writeFileSync(outputPath, JSON.stringify(evidence, null, 2) + '\n');
    console.log(JSON.stringify({ counts: report.counts, errors: report.errors,
      historicalMigrationCandidates: evidence.historicalMigrationCandidates }, null, 2));
    if (report.errors.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
