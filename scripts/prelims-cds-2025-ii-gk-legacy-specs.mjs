import assert from 'node:assert/strict';
import proposals from '../content/staging/cds-2025-ii-gk-legacy-taxonomy-proposals.json' with { type: 'json' };
import firstGccReview from '../content/staging/cds-2025-ii-gk-legacy-boundary-review-03.json' with { type: 'json' };
import secondGccReview from '../content/staging/cds-2025-ii-gk-legacy-gcc-boundary-review-b.json' with { type: 'json' };

const gccParent = secondGccReview.correctedLegacy;
assert.notEqual(firstGccReview.reviewerId, secondGccReview.reviewerId);
assert.deepEqual(firstGccReview.leafBoundaryDecision.correctedLegacy, gccParent);

const staticBoundaries = [
  {
    proposalId: 'post-independence-diplomatic-agreements',
    leaf: {
      label: 'Post-independence diplomatic agreements',
      id: 'subtopic:history:modern-india-national-movement:post-independence-india:post-independence-diplomatic-agreements',
      registryId: 'syllabus:history/modern-india-national-movement/post-independence-india/post-independence-diplomatic-agreements',
      registryParentId: 'syllabus:history/modern-india-national-movement/post-independence-india',
      order: 2,
    },
    definition: {
      includes: ['Parties, terms and immediate historical purpose of a named diplomatic agreement or peace settlement involving independent India'],
      excludes: ['Comparing the dates of different kinds of post-1947 events', 'General bilateral relationships', 'Recent negotiations or treaty updates'],
      rationale: 'Use when a specific historical agreement’s parties, terms or settlement identify the answer. Use post-independence chronology when ordering several distinct events is the solving task.',
      positiveExamples: [
        { questionId: 'cds-2025-ii-gk-011', reason: 'Identifies the two parties to the Tashkent Agreement.' },
        { questionId: 'nda-2024-ii-133', reason: 'Distinguishes the five principles of the 1954 India–China Panchsheel agreement from an unrelated policy.' },
      ],
      nearMisses: [{ questionId: 'cds-2025-ii-gk-001', reason: 'The Simla Agreement is one of four milestones whose chronological order is tested.' }],
    },
  },
  {
    proposalId: 'history-of-civilian-honours',
    leaf: {
      label: 'History of civilian honours',
      id: 'subtopic:history:modern-india-national-movement:post-independence-india:history-of-civilian-honours',
      registryId: 'syllabus:history/modern-india-national-movement/post-independence-india/history-of-civilian-honours',
      registryParentId: 'syllabus:history/modern-india-national-movement/post-independence-india',
      order: 3,
    },
    definition: {
      includes: ['Institution of India’s national civilian honours, inaugural or historical recipients, and historical discontinuations or changes'],
      excludes: ['Recipients announced in a contemporary awards cycle', 'Constitutional treatment of titles when award history is incidental', 'Military gallantry awards'],
      rationale: 'Use for established facts about the origin and history of civilian honours. Add a separate political or legal placement only if the question independently tests it.',
      positiveExamples: [
        { questionId: 'cds-2025-ii-gk-015', reason: 'One statement tests Rajagopalachari’s place among the inaugural Bharat Ratna recipients.' },
        { questionId: 'cse-2021-gs-i-96', reason: 'One statement requires knowing the year of institution and interruptions in the Padma awards.' },
      ],
      nearMisses: [{ questionId: 'nda-2019-ii-148', reason: 'Asks how many people received Bharat Ratna alongside Pranab Mukherjee in that examination year’s award cycle.' }],
    },
  },
  {
    proposalId: 'poverty-alleviation-and-livelihoods-programmes',
    leaf: {
      label: 'Poverty alleviation and livelihoods programmes',
      id: 'subtopic:social-development:poverty-inclusion:poverty-and-inequality:poverty-alleviation-and-livelihoods-programmes',
      registryId: 'syllabus:social-development/poverty-inclusion/poverty-and-inequality/poverty-alleviation-and-livelihoods-programmes',
      registryParentId: 'syllabus:social-development/poverty-inclusion/poverty-and-inequality',
      order: 6,
    },
    definition: {
      includes: ['Programme objectives, target groups and components of established rural and urban poverty-alleviation and livelihoods missions'],
      excludes: ['Poverty-line calculation and deprivation metrics', 'General credit or self-help-group mechanisms without a programme attribution task', 'Edition-specific uptake figures, allocations or announcements'],
      rationale: 'Use when a named scheme’s scope or an exact component determines the answer. Distinguish programme design from general welfare administration and inclusive-development mechanisms.',
      positiveExamples: [
        { questionId: 'cds-2025-ii-gk-120', reason: 'Identifies the livelihoods programme responsible for the SM&ID component.' },
        { questionId: 'capf-2022-i-54', reason: 'Distinguishes established rural and urban employment programmes and their programme history.' },
      ],
      nearMisses: [{ questionId: 'nda-2025-ii-144', reason: 'Asks for the district coverage of MGNREGA in the specific 2024–25 reporting period.' }],
    },
  },
];

const amendments = [...proposals.proposals, ...staticBoundaries.map(proposal => ({ ...proposal, classificationTag: 'Static' }))];

export const legacyPilotAmendments = amendments.map(({ proposalId, newChapter, leaf, definition, classificationTag }) => {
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
      ...(classificationTag ? { classificationTag } : {}),
    },
  };
});
