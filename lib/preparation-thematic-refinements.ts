import type { PreparationExam } from './preparation-exams';
import type { PracticeInventoryNode, PracticeSubject } from './pyq-catalog';

type Addition = {
  id: string;
  parentId: string;
  label: string;
  kind: 'head' | 'topic' | 'subtopic';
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
  legacyLeaf('economy:development:development-policy', 'high-frequency-indicators', 'High-frequency economic indicators'),
  legacyLeaf('economy:economic-foundations:national-income', 'aggregate-demand-and-saving', 'Aggregate demand and saving'),
  legacyLeaf('social-development:health-nutrition:nutrition', 'food-nutrient-profiles', 'Food nutrient profiles'),
  legacyLeaf('geography:physical-geography:rocks-and-minerals', 'rock-porosity-and-permeability', 'Rock porosity and permeability'),
  legacyLeaf('science:chemistry:materials-and-applications', 'carbon-allotropes', 'Carbon allotropes', sharedScience),
  legacyLeaf('environment:pollution:pollutants-and-impacts', 'acid-rain', 'Acid rain'),
  legacyLeaf('geography:indian-geography:industry-and-transport', 'indian-ports', 'Indian ports'),
  legacyLeaf('history:ancient-india:sources-and-chronology', 'ancient-texts-and-chronology', 'Ancient texts and chronology'),
  legacyLeaf('international-relations-organisations:regional-groupings:regional-and-plurilateral-forums', 'european-cooperative-security-organisations', 'European cooperative security organisations'),
  legacyLeaf('international-relations-organisations:international-institutions:global-institutions', 'united-nations-operating-rules', 'United Nations operating rules'),
  legacyLeaf('history:modern-india-national-movement:social-and-religious-reform', 'western-indian-social-reformers', 'Western Indian social reformers'),
  legacyLeaf('history:ancient-india:sources-and-chronology', 'archaeological-pottery', 'Archaeological pottery'),
  legacyLeaf('history:ancient-india:post-mauryan-states', 'vakatakas', 'Vakatakas'),
  legacyLeaf('international-relations-organisations:india-s-relations:bilateral-relations', 'recurring-military-exercises', 'Recurring military exercises', defence),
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
  pdfLeaf('development/topics/02', 'high-frequency-indicators', 'High-frequency economic indicators'),
  pdfLeaf('development/topics/01', 'aggregate-demand-and-saving', 'Aggregate demand and saving'),
  pdfLeaf('development/topics/13', 'food-nutrient-profiles', 'Food nutrient profiles'),
  pdfLeaf('geography/physical-geography/06', 'rock-porosity-and-permeability', 'Rock porosity and permeability'),
  pdfLeaf('science/topics/02', 'carbon-allotropes', 'Carbon allotropes', sharedScience),
  pdfLeaf('geography/world-geography/05', 'european-cooperative-security-organisations', 'European cooperative security organisations'),
  pdfLeaf('geography/world-geography/05', 'united-nations-operating-rules', 'United Nations operating rules'),
  pdfLeaf('history/modern-india/04', 'western-indian-social-reformers', 'Western Indian social reformers'),
  { id: 'pdf-gs:history/ancient-india/prehistoric-cultures', parentId: 'pdf-gs:history/ancient-india', label: 'Prehistoric cultures', kind: 'topic' },
  pdfLeaf('history/ancient-india/prehistoric-cultures', 'neolithic-farming-and-settlement', 'Neolithic farming and settlement'),
  pdfLeaf('history/ancient-india/19', 'archaeological-pottery', 'Archaeological pottery'),
  pdfLeaf('history/ancient-india/06', 'vakatakas', 'Vakatakas'),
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
