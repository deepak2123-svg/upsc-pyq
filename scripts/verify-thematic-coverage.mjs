import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const THEMATIC_TARGETS = Object.freeze([
  'nda-maths', 'nda-english', 'nda-gs', 'nda-science',
  'cds-english', 'cds-gk', 'cds-maths', 'cse-gs', 'cse-csat',
]);

const sources = new Set(['CSE', 'CAPF', 'CDS', 'NDA']);
const eligible = new Set(['official-final', 'official-provisional', 'reasoned-verified']);
const reviewDecisions = new Set(['approved', 'no-fit', 'gap']);
const reviewConfidences = new Set(['high', 'medium', 'low']);
const placementRoles = new Set(['primary', 'additional']);
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const placeholder = /^(?:none|n\/?a|pending|unknown|unreviewed|unverified|placeholder|stub|todo|tbd|default|(?:awaiting|not)[ -]review(?:ed)?|not applicable|no fit)[.!]?$/i;
const hasEvidence = value => hasText(value) && !placeholder.test(value.trim());
const isNumber = value => Number.isInteger(value) && value > 0;
const key = (...parts) => JSON.stringify(parts);
const membershipKey = ({ questionId, exam, year, viewId, leafId }) => key(questionId, exam, year, viewId, leafId);

function list(value, label, errors) {
  if (Array.isArray(value)) return value;
  errors.push(`${label} must be an array.`);
  return [];
}

function indexBy(rows, getKey, label, errors) {
  const index = new Map();
  for (const row of list(rows, label, errors)) {
    const id = getKey(row);
    if (id === undefined) errors.push(`Invalid entry in ${label}.`);
    else if (index.has(id)) errors.push(`Duplicate entry in ${label}: ${id}.`);
    else index.set(id, row);
  }
  return index;
}

function requireSet(expected, actual, label, errors) {
  for (const id of expected) {
    if (!actual.has(id)) errors.push(`Missing ${label}: ${id}.`);
  }
  for (const id of actual.keys()) {
    if (!expected.has(id)) errors.push(`Unexpected ${label}: ${id}.`);
  }
}

function checkReview(review, leaves, label, errors, { tentative = false, adjudicateUnavailableProposals = false } = {}) {
  if (!hasEvidence(review?.reviewerId) || !reviewDecisions.has(review.decision) || !hasEvidence(review.rationale)) {
    errors.push(`Incomplete semantic review for ${label}.`);
    return;
  }
  if (!reviewConfidences.has(review.confidence)) {
    errors.push(`Missing or invalid confidence for ${label}.`);
    return;
  }
  const rows = indexBy(review.placements, placement => hasText(placement?.leafId) ? placement.leafId : undefined,
    `review placements for ${label}`, errors);
  if (review.decision === 'approved') {
    const roles = [...rows.values()].map(placement => placement.role);
    if (roles.filter(role => role === 'primary').length !== 1 || roles.some(role => !placementRoles.has(role))) {
      errors.push(`An approved review needs exactly one primary and valid placement roles for ${label}.`);
    }
    if (!tentative && rows.size > 2) errors.push(`A final decision permits at most one additional placement for ${label}.`);
  } else if (rows.size) {
    errors.push(`A ${review.decision} review cannot contain approved placements for ${label}.`);
  }
  const unavailablePlacements = [...rows.keys()].filter(leafId => !leaves.has(leafId));
  if (!tentative || !adjudicateUnavailableProposals) {
    for (const leafId of unavailablePlacements) errors.push(`Invalid destination leaf for ${label}: ${leafId}.`);
  }
  return {
    identity: review.reviewerId.trim().toLowerCase(),
    outcome: key(review.decision, [...rows.values()].map(placement => key(placement.leafId, placement.role)).sort()),
    decision: review.decision,
    confidence: review.confidence,
    placements: [...rows.values()],
    unavailablePlacements,
  };
}

function decide(row, leaves, label, errors, adjudicateUnavailableProposals) {
  const rows = list(row.reviews, `reviews for ${label}`, errors);
  if (rows.length !== 2) {
    errors.push(`Expected two semantic reviews for ${label}.`);
    return;
  }
  const [first, second] = rows.map(review => checkReview(review, leaves, label, errors, { tentative: true, adjudicateUnavailableProposals }));
  if (!first || !second) return;
  if (first.identity === second.identity) {
    errors.push(`Reviewer identities must differ for ${label}.`);
    return;
  }
  if (row.reopenReason !== undefined) {
    errors.push(hasEvidence(row.reopenReason) ? `Reopened semantic decision for ${label}.` : `Missing reopening reason for ${label}.`);
    return;
  }
  const needsAdjudication = first.outcome !== second.outcome
    || [first, second].some(review => review.decision === 'gap' || review.confidence !== 'high' || review.placements.length > 2 || review.unavailablePlacements.length);
  if (!row.adjudication) {
    if (!needsAdjudication) return first;
    errors.push(`Adjudication required for ${label}.`);
    return;
  }
  const final = checkReview(row.adjudication, leaves, `adjudication of ${label}`, errors);
  if (!final) return;
  if (final.identity === first.identity || final.identity === second.identity || !hasEvidence(row.adjudication.competingRationale)) {
    errors.push(`Adjudication needs a third identity and a reason against the competing placement for ${label}.`);
    return;
  }
  if (final.decision === 'gap') {
    errors.push(`Unresolved taxonomy gap for ${label}.`);
    return;
  }
  return final;
}

function reviewEvidence(input, { requirePaperScope = false, correctionScope, adjudicateUnavailableProposals = false } = {}) {
  const errors = [];
  const expectedTargets = new Set(THEMATIC_TARGETS);
  const targets = indexBy(input?.targets === undefined ? THEMATIC_TARGETS : input.targets,
    id => hasText(id) ? id : undefined, 'destination views', errors);
  requireSet(expectedTargets, targets, 'destination view', errors);
  const leaves = new Map(THEMATIC_TARGETS.map(viewId => [viewId, new Set()]));
  for (const entry of list(input?.leaves, 'destination leaves', errors)) {
    if (!leaves.has(entry?.viewId) || !hasText(entry.leafId) || leaves.get(entry.viewId).has(entry.leafId)) {
      errors.push(`Invalid or repeated destination leaf: ${key(entry?.viewId, entry?.leafId)}.`);
      continue;
    }
    leaves.get(entry.viewId).add(entry.leafId);
  }
  for (const [viewId, ids] of leaves) {
    if (!ids.size) errors.push(`No destination leaves registered for ${viewId}.`);
  }

  const papers = indexBy(input?.papers, paper => hasText(paper?.paperId) ? paper.paperId : undefined, 'source papers', errors);
  const questions = indexBy(input?.questions, question => hasText(question?.questionId) ? question.questionId : undefined, 'source questions', errors);
  if (correctionScope) {
    if (!correctionScope.size) errors.push('The thematic correction scope is empty.');
    requireSet(new Set(correctionScope.keys()), questions, 'correction question', errors);
  }
  if (!papers.size) errors.push('The source paper register is empty.');
  if (requirePaperScope || input?.expectedPaperIds !== undefined) {
    const expected = indexBy(input?.expectedPaperIds, id => hasText(id) ? id : undefined, 'expected source papers', errors);
    requireSet(new Set(expected.keys()), papers, 'source paper', errors);
  }
  const canonical = new Map();
  let expectedSlots = 0;
  let withdrawnSlots = 0;
  let eligibleSlots = 0;
  for (const [paperId, paper] of papers) {
    if (!sources.has(paper.exam) || !isNumber(paper.year)) errors.push(`Invalid source identity for ${paperId}.`);
    const numbers = indexBy(paper.expectedQuestionNumbers, number => isNumber(number) ? number : undefined, `expected numbers for ${paperId}`, errors);
    if (!numbers.size) errors.push(`No expected question numbers for ${paperId}.`);
    expectedSlots += numbers.size;
    const slots = indexBy(paper.questionSlots, slot => isNumber(slot?.number) ? slot.number : undefined, `source slots for ${paperId}`, errors);
    requireSet(new Set(numbers.keys()), slots, `source slot in ${paperId}`, errors);
    for (const [number, slot] of slots) {
      const label = `${paperId} Q${number}`;
      if (hasText(slot.questionId)) {
        if (canonical.has(slot.questionId)) errors.push(`Question ID reused by different source slots: ${slot.questionId}.`);
        else canonical.set(slot.questionId, { paper, slot });
      }
      if (slot.disposition === 'withdrawn') {
        withdrawnSlots += 1;
        if (!hasEvidence(slot.evidence)) errors.push(`Withdrawal evidence missing for ${label}.`);
        continue;
      }
      if (!eligible.has(slot.disposition)) {
        errors.push(`Unresolved source disposition for ${label}: ${slot.disposition ?? 'missing'}.`);
        continue;
      }
      eligibleSlots += 1;
      if (!hasEvidence(slot.evidence)) errors.push(`Source disposition evidence missing for ${label}.`);
      if (!hasText(slot.questionId) || ((!correctionScope || correctionScope.has(slot.questionId)) && !questions.has(slot.questionId))) {
        errors.push(`Missing canonical question review for ${label}.`);
      }
    }
  }
  if (input?.existingQuestionIds !== undefined) {
    const existing = indexBy(input.existingQuestionIds, id => hasText(id) ? id : undefined, 'existing canonical question IDs', errors);
    for (const id of existing.keys()) {
      if (!canonical.has(id)) errors.push(`Existing canonical question has no source slot: ${id}.`);
    }
  }

  const approved = [];
  let destinationDecisions = 0;
  for (const [questionId, question] of questions) {
    const source = canonical.get(questionId);
    if (!source || source.paper.paperId !== question.paperId || source.slot.number !== question.number) {
      errors.push(`Question review does not match a source slot: ${questionId}.`);
      continue;
    }
    if (!eligible.has(source.slot.disposition)) {
      errors.push(`Ineligible source question has a placement review: ${questionId}.`);
      continue;
    }
    const decisions = indexBy(question.decisions, row => hasText(row?.viewId) ? row.viewId : undefined, `destination decisions for ${questionId}`, errors);
    const questionTargets = correctionScope ? correctionScope.get(questionId) : expectedTargets;
    if (!questionTargets?.size || [...questionTargets].some(viewId => !expectedTargets.has(viewId))) {
      errors.push(`Invalid thematic correction scope for ${questionId}.`);
      continue;
    }
    requireSet(questionTargets, decisions, `destination decision for ${questionId}`, errors);
    for (const [viewId, row] of decisions) {
      if (!leaves.has(viewId)) continue;
      const final = decide(row, leaves.get(viewId), `${questionId} in ${viewId}`, errors, adjudicateUnavailableProposals);
      if (!final) continue;
      destinationDecisions += 1;
      for (const { leafId, role } of final.placements) {
        approved.push({ questionId, exam: source.paper.exam, year: source.paper.year, viewId, leafId, role });
      }
    }
  }

  return {
    canonical, leaves,
    report: {
      errors: errors.sort(),
      counts: {
        papers: papers.size, expectedSlots, eligibleSlots, withdrawnSlots, destinationDecisions,
        approvedMemberships: approved.length,
      },
      approved: approved.sort((a, b) => membershipKey(a).localeCompare(membershipKey(b))),
    },
  };
}

/** Validate the editorial evidence and derive expected memberships without a runtime export. */
export function verifyThematicEvidence(input, options) {
  return reviewEvidence(input, options).report;
}

/** Compare approved editorial decisions with one runtime membership export. */
export function verifyThematicCoverage(input, options) {
  const { canonical, leaves, report } = reviewEvidence(input, options);
  const { errors } = report;
  const expected = indexBy(report.approved, membershipKey, 'approved memberships', errors);
  const actual = indexBy(input?.runtime, row => {
    if (!hasText(row?.questionId) || !sources.has(row.exam) || !isNumber(row.year)
      || !leaves.get(row.viewId)?.has(row.leafId) || row.role !== undefined && !placementRoles.has(row.role)) return;
    return membershipKey(row);
  }, 'runtime memberships', errors);
  requireSet(new Set(expected.keys()), actual, 'runtime membership', errors);
  for (const [id, row] of actual) {
    if (canonical.get(row.questionId)?.slot.disposition === 'withdrawn') errors.push(`Withdrawn question in runtime membership: ${id}.`);
    const expectedRow = expected.get(id);
    if (expectedRow && row.role !== undefined && row.role !== expectedRow.role) errors.push(`Incorrect runtime placement role: ${id}.`);
  }

  return {
    ...report,
    errors: errors.sort(),
    counts: { ...report.counts, runtimeMemberships: actual.size },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { 'require-paper-scope': { type: 'boolean' }, 'evidence-only': { type: 'boolean' } },
    });
    const [evidencePath, runtimePath] = positionals;
    if (!evidencePath || positionals.length > 2 || values['evidence-only'] && runtimePath) {
      throw new Error('Usage: node scripts/verify-thematic-coverage.mjs [--require-paper-scope] [--evidence-only] evidence.json [runtime.json]');
    }
    const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'));
    if (runtimePath) {
      const runtime = JSON.parse(readFileSync(runtimePath, 'utf8'));
      evidence.runtime = Array.isArray(runtime) ? runtime : runtime?.runtime;
      if (runtime?.leaves !== undefined) evidence.leaves = runtime.leaves;
    }
    const verify = values['evidence-only'] ? verifyThematicEvidence : verifyThematicCoverage;
    const report = verify(evidence, { requirePaperScope: values['require-paper-scope'] });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    if (report.errors.length) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
