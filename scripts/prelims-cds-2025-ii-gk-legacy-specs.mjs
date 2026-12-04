import assert from 'node:assert/strict';
import proposals from '../content/staging/cds-2025-ii-gk-legacy-taxonomy-proposals.json' with { type: 'json' };
import firstGccReview from '../content/staging/cds-2025-ii-gk-legacy-boundary-review-03.json' with { type: 'json' };
import secondGccReview from '../content/staging/cds-2025-ii-gk-legacy-gcc-boundary-review-b.json' with { type: 'json' };

const gccParent = secondGccReview.correctedLegacy;
assert.notEqual(firstGccReview.reviewerId, secondGccReview.reviewerId);
assert.deepEqual(firstGccReview.leafBoundaryDecision.correctedLegacy, gccParent);

export const legacyPilotAmendments = proposals.proposals.map(({ proposalId, newChapter, leaf, definition }) => {
  const amendedLeaf = proposalId === 'global-capability-centres' ? {
    ...leaf, id: gccParent.leafId, parentId: gccParent.parentId, order: gccParent.order,
    registryId: gccParent.registryLeafId, registryParentId: gccParent.registryParentId,
  } : leaf;
  const example = ({ questionId, reason }) => questionId + ': ' + reason;
  return {
    proposalId, newChapter, leaf: amendedLeaf,
    spec: {
      includes: definition.includes,
      excludes: definition.excludes,
      placementRule: definition.rationale,
      representativeQuestions: definition.positiveExamples.map(example),
      nearMissQuestions: definition.nearMisses.map(example),
      editorialExampleStatus: 'source-question-reviewed',
    },
  };
});
