import type { PreparationExam } from './preparation-exams';
import type { PracticeInventoryNode, PracticeSubject } from './pyq-catalog';

type Addition = {
  id: string;
  parentId: string;
  label: string;
  kind: 'head' | 'subtopic';
  targets?: readonly PreparationExam[];
};

function legacyLeaf(parent: string, slug: string, label: string, targets?: readonly PreparationExam[]): Addition {
  return { id: `subtopic:${parent}:${slug}`, parentId: `topic:${parent}`, label, kind: 'subtopic', targets };
}

function pdfLeaf(parent: string, slug: string, label: string, targets?: readonly PreparationExam[]): Addition {
  return { id: `pdf-gs:${parent}/reviewed/${slug}`, parentId: `pdf-gs:${parent}`, label, kind: 'subtopic', targets };
}

const defence = ['NDA', 'CDS'] as const;
const sharedScience = ['CDS', 'CSE'] as const;

// These declarations define empty leaves. Reviewed releases supply their exact question memberships.
const legacyAdditions = [
  legacyLeaf('science:chemistry:matter-and-reactions', 'states-of-matter', 'States of matter and phase changes', sharedScience),
  legacyLeaf('science:health-biotechnology:biotechnology', 'milestones', 'Biotechnology milestones'),
  legacyLeaf('science:space:space-science', 'solar-system-origins', 'Origin of the Solar System', ['NDA']),
  legacyLeaf('history:art-culture:living-heritage', 'historical-dress-and-adornment', 'Historical dress and adornment'),
  legacyLeaf('polity:governance:public-policy-and-administration', 'critical-information-infrastructure', 'Critical information infrastructure', ['NDA']),
  legacyLeaf('polity:governance:public-policy-and-administration', 'administrative-reform', 'Administrative reform'),
  legacyLeaf('economy:public-finance:taxation', 'tax-incidence', 'Tax incidence'),
];

const pdfAdditions: readonly Addition[] = [
  pdfLeaf('science/topics/02', 'states-of-matter', 'States of matter and phase changes', sharedScience),
  pdfLeaf('science/topics/03', 'biotechnology-milestones', 'Biotechnology milestones', sharedScience),
  pdfLeaf('history/ancient-india/14', 'historical-dress-and-adornment', 'Historical dress and adornment'),
  pdfLeaf('history/medieval-india/10', 'historical-dress-and-adornment', 'Historical dress and adornment'),
  pdfLeaf('polity/topics/16', 'critical-information-infrastructure', 'Critical information infrastructure', ['NDA']),
  pdfLeaf('current-events/topics/11', 'olympic-and-paralympic-events', 'Olympic and Paralympic events', defence),
  pdfLeaf('geography/world-geography/05', 'indian-ocean-cooperation-frameworks', 'Indian Ocean cooperation frameworks'),
  pdfLeaf('development/topics/05', 'tax-incidence', 'Tax incidence'),
  { id: 'pdf-gs:development/economic-fundamentals', parentId: 'subject:pdf-gs:development', label: 'Economic fundamentals', kind: 'head' },
  pdfLeaf('development/economic-fundamentals', 'public-goods', 'Public goods'),
  pdfLeaf('development/economic-fundamentals', 'externalities', 'Externalities'),
];

export function thematicSyllabusAdditions(
  target: PreparationExam,
  layout: 'legacy' | 'pdf',
  subjects: readonly PracticeSubject[],
  nodes: readonly PracticeInventoryNode[],
): PracticeInventoryNode[] {
  const byId = new Map([...subjects, ...nodes].map(node => [node.id, node]));
  const lastOrder = new Map<string, number>();
  for (const { parentId, order } of nodes) {
    if (parentId) lastOrder.set(parentId, Math.max(lastOrder.get(parentId) ?? 0, order));
  }
  const additions: PracticeInventoryNode[] = [];
  for (const { id, parentId, label, kind, targets } of layout === 'pdf' ? pdfAdditions : legacyAdditions) {
    if (targets && !targets.includes(target)) continue;
    const parent = byId.get(parentId);
    if (!parent || byId.has(id)) throw new Error('Invalid reviewed syllabus addition: ' + id);
    const order = (lastOrder.get(parentId) ?? 0) + 1;
    const node: PracticeInventoryNode = {
      id, parentId, label, kind, order, subjectId: 'subjectId' in parent ? parent.subjectId : parent.id,
      questionCount: 0, examCounts: { CSE: 0, CAPF: 0, CDS: 0, NDA: 0 },
      ...(kind === 'subtopic' ? { questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: [] } } : {}),
    };
    additions.push(node);
    byId.set(id, node);
    lastOrder.set(parentId, order);
  }
  return additions;
}
