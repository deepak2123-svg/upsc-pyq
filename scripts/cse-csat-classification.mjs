import assert from 'node:assert/strict';
import review from '../content/taxonomy/cse-csat-placement-corrections.json' with { type: 'json' };

const slug = label => label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function reviewedCsatClassification(id, original, sourceTextHash, optionsHash) {
  const correction = review.records[id];
  if (!correction) return original;

  assert.equal(sourceTextHash, correction.expectedSourceTextHash, id + ': source changed');
  assert.equal(optionsHash, correction.expectedOptionsHash, id + ': options changed');
  assert.equal(original.primaryId, correction.expectedPrimaryId, id + ': original placement changed');
  const [section, chapter, leaf] = correction.destination;
  return {
    ...original,
    primaryId: 'subtopic:csat:' + correction.destination.map(slug).join(':'),
    section,
    chapter,
    leaf,
    rationale: correction.rationale,
    secondPass: {
      status: 'approved',
      reviewedAt: review.reviewedAt,
      assessment: 'Rechecked the question and choices against the supplied CSAT syllabus and equivalent questions across years.',
    },
  };
}
