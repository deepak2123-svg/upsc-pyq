import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2024-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2024-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2024-i-official-review-policy.json' with { type: 'json' };
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher } from './build-capf-thematic-source.mjs';

const revision = 'capf-2024-i-thematic-v1';

export function capf2024SourceEvidence(sourcePdf) {
  return capfThematicSourceEvidence({
    paper, key, policy, year: 2024, bookletCode: 'KSCB-A-GAI', droppedQuestions: [82],
    materialHash: '2e4eefca75d13fa1b9894ae51489f2ba11a552fa273ffaf22e683ce74fc80fbf',
  }, sourcePdf);
}

export function buildCapf2024ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  const source = capf2024SourceEvidence(sourcePdf);
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source, strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2024_review_a', 'capf_2024_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2024ThematicRelease);
}
