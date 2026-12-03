import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { THEMATIC_TARGETS } from './verify-thematic-coverage.mjs';

const tuple = review => JSON.stringify([review.decision, [...review.placements].sort()]);
const hasText = value => typeof value === 'string' && value.trim().length > 0;

function normalizedDecision(row, viewId) {
  const target = row.targets?.[viewId];
  const noFit = row.noFit?.[viewId];
  const gap = row.gaps?.[viewId];
  assert.equal([target, noFit, gap].filter(value => value !== undefined).length, 1,
    `Q${row.number} needs exactly one call for ${viewId}`);
  if (target) {
    assert.ok(target.decision === 'approved' && hasText(target.leafId) && hasText(target.rationale),
      `Invalid placement for Q${row.number} ${viewId}`);
    assert.ok(['high', 'medium', 'low'].includes(target.confidence), `Missing confidence for Q${row.number} ${viewId}`);
    const additionalIds = target.additionalLeafIds ?? target.additionalTargets?.map(entry => entry.leafId) ?? [];
    assert.ok(Array.isArray(additionalIds) && new Set(additionalIds).size === additionalIds.length && additionalIds.every(id => hasText(id) && id !== target.leafId),
      `Invalid additional placement for Q${row.number} ${viewId}`);
    return {
      decision: 'approved', confidence: target.confidence,
      rationale: [target.rationale, ...(target.additionalTargets ?? []).map(entry => entry.rationale)].filter(hasText).join(' '),
      placements: [`primary:${target.leafId}`, ...additionalIds.map(id => `additional:${id}`)],
    };
  }
  assert.ok(hasText(gap ?? noFit), `Missing rationale for Q${row.number} in ${viewId}`);
  return { decision: gap ? 'gap' : 'no-fit', confidence: gap ? 'medium' : 'high', rationale: gap ?? noFit, placements: [] };
}

export function loadReview(review, expectedNumbers) {
  assert.ok(hasText(review.reviewerId) && Array.isArray(review.rows), 'Reviewer identity and rows are required');
  const indexed = new Map();
  const targetIds = new Set(THEMATIC_TARGETS);
  for (const row of review.rows) {
    assert.ok(expectedNumbers.has(row.number) && !indexed.has(row.number), `Invalid or repeated Q${row.number}`);
    assert.ok(hasText(row.concept), `Missing solving concept for Q${row.number}`);
    const decisions = [row.targets, row.noFit, row.gaps].flatMap(group => Object.keys(group ?? {}));
    assert.ok(decisions.every(viewId => targetIds.has(viewId)), `Unknown target for Q${row.number}`);
    indexed.set(row.number, Object.fromEntries(THEMATIC_TARGETS.map(viewId => [viewId, normalizedDecision(row, viewId)])));
  }
  return indexed;
}

/** Compare blind reviewer outputs without converting them to publishing evidence. */
export function compareThematicReviews({ expectedNumbers, sourcePdfSha256, first, second }) {
  assert.ok(/^[a-f0-9]{64}$/.test(sourcePdfSha256), 'An authenticated source PDF hash is required');
  assert.equal(first.sourcePdfSha256, sourcePdfSha256, 'First reviewer used a different source');
  assert.equal(second.sourcePdfSha256, sourcePdfSha256, 'Second reviewer used a different source');
  assert.ok(hasText(first.reviewerId) && hasText(second.reviewerId)
    && first.reviewerId.trim().toLowerCase() !== second.reviewerId.trim().toLowerCase(),
  'Blind reviews must come from distinct reviewers');
  const expected = new Set(expectedNumbers);
  assert.ok(expected.size > 0 && expected.size === expectedNumbers.length && [...expected].every(number => Number.isInteger(number) && number > 0),
    'Expected printed question numbers are required');
  const firstRows = loadReview(first, expected);
  const secondRows = loadReview(second, expected);
  const missing = { first: [], second: [] };
  const adjudication = [];
  let agreements = 0;
  for (const number of expected) {
    const left = firstRows.get(number);
    const right = secondRows.get(number);
    if (!left) missing.first.push(number);
    if (!right) missing.second.push(number);
    if (!left || !right) continue;
    for (const viewId of THEMATIC_TARGETS) {
      const reasons = [];
      const a = left[viewId];
      const b = right[viewId];
      if (tuple(a) !== tuple(b)) reasons.push('different-decision');
      if (a.decision === 'gap' || b.decision === 'gap') reasons.push('taxonomy-gap');
      if ([a, b].some(review => review.confidence === 'medium' || review.confidence === 'low')) reasons.push('confidence');
      if ([a, b].some(review => review.placements.length > 2)) reasons.push('additional-placement-limit');
      if (reasons.length) adjudication.push({ number, viewId, reasons, first: a, second: b });
      else agreements++;
    }
  }
  return {
    sourcePdfSha256, reviewers: [first.reviewerId, second.reviewerId], expectedQuestions: expected.size,
    questionsCompared: expected.size - new Set([...missing.first, ...missing.second]).size,
    decisionsInAgreement: agreements, missing, adjudication,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [sourceFile, firstFile, secondFile] = process.argv.slice(2);
    assert.ok(sourceFile && firstFile && secondFile,
      'Usage: node scripts/compare-thematic-reviews.mjs source-reconciliation.json review-a.json review-b.json');
    const read = path => JSON.parse(readFileSync(path, 'utf8'));
    const source = read(sourceFile);
    assert.equal(source.workflowState, 'source-review-complete', 'Source review still open');
    const result = compareThematicReviews({
      expectedNumbers: Array.from({ length: source.sourceIdentity.expectedSlots }, (_, index) => index + 1),
      sourcePdfSha256: source.sourceIdentity.questionPaperSha256,
      first: read(firstFile), second: read(secondFile),
    });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
