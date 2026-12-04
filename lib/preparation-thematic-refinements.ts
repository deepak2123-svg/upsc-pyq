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
const legacyAdditions: readonly Addition[] = [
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
  legacyLeaf('environment:biodiversity:species-and-relationships', 'extremophiles-and-habitat-tolerances', 'Extremophiles and habitat tolerances'),
  legacyLeaf('science:biology:genetics', 'crop-hybridisation', 'Crop hybridisation', ['NDA']),
  legacyLeaf('science:biology:cell-and-genetics', 'crop-hybridisation', 'Crop hybridisation', sharedScience),
  { id: 'head:polity:defence-and-security', parentId: 'subject:polity', label: 'Defence and security', kind: 'head' },
  { id: 'topic:polity:defence-and-security:technology-and-platforms', parentId: 'head:polity:defence-and-security', label: 'Technology and platforms', kind: 'topic' },
  legacyLeaf('polity:defence-and-security:technology-and-platforms', 'naval-aviation-systems', 'Naval aviation systems'),
  legacyLeaf('polity:defence-and-security:technology-and-platforms', 'missile-classification', 'Missile classification'),
  legacyLeaf('polity:defence-and-security:technology-and-platforms', 'military-aircraft-recognition', 'Military aircraft recognition', defence),
  legacyLeaf('polity:defence-and-security:technology-and-platforms', 'missile-platform-recognition', 'Missile platform recognition', defence),
  { id: 'topic:polity:defence-and-security:security-institutions', parentId: 'head:polity:defence-and-security', label: 'Security institutions', kind: 'topic', targets: defence },
  legacyLeaf('polity:defence-and-security:security-institutions', 'central-police-and-paramilitary-institutions', 'Central police and paramilitary institutions', defence),
  legacyLeaf('polity:federalism-local-government:union-state-relations', 'features-of-federal-systems', 'Features of federal systems'),
  legacyLeaf('history:art-culture:painting', 'malwa-sultanate-painting', 'Malwa Sultanate painting'),
  legacyLeaf('history:modern-india-national-movement:colonial-economy', 'colonial-agency-houses', 'Colonial agency houses'),
  legacyLeaf('geography:indian-geography:population-and-settlements', 'linguistic-geography', 'Linguistic geography'),
  legacyLeaf('polity:constitutional-foundations:constitutional-structure', 'sources-of-indian-law', 'Sources of Indian law'),
  legacyLeaf('economy:industry-services-infrastructure:services-and-infrastructure', 'urban-infrastructure-programmes', 'Urban infrastructure programmes'),
  legacyLeaf('history:art-culture:painting', 'colonial-painting-and-patronage', 'Colonial painting and patronage'),
  legacyLeaf('history:modern-india-national-movement:independence-and-integration', 'partition-narratives', 'Partition narratives'),
  legacyLeaf('international-relations-organisations:regional-groupings:regional-and-plurilateral-forums', 'regional-organisation-headquarters', 'Regional organisation headquarters'),
  legacyLeaf('geography:indian-geography:industry-and-transport', 'road-infrastructure-agencies', 'Road infrastructure agencies'),
  legacyLeaf('current-affairs:science-technology-health:discoveries-and-innovation', 'cybersecurity-directions', 'Cybersecurity directions'),
  legacyLeaf('economy:development:development-policy', 'sdg-performance-measurement', 'SDG performance measurement'),
  legacyLeaf('economy:external-sector:trade-and-exchange-rates', 'regional-trade-partners', 'Regional trade partners'),
  legacyLeaf('science:biology:animal-biology', 'animal-tissues', 'Animal tissues', sharedScience),
  legacyLeaf('science:biology:human-physiology', 'aerobic-and-anaerobic-respiration', 'Aerobic and anaerobic respiration', sharedScience),
  legacyLeaf('science:physics:light-and-electricity', 'luminous-and-nonluminous-objects', 'Luminous and non-luminous objects', sharedScience),
  legacyLeaf('science:physics:light-and-optics', 'luminous-and-nonluminous-objects', 'Luminous and non-luminous objects', ['NDA']),
  legacyLeaf('science:chemistry:materials-and-applications', 'metal-reactivity', 'Reactivity of metals', sharedScience),
  legacyLeaf('economy:economic-foundations:core-concepts', 'production-possibility-frontiers', 'Production possibility frontiers'),
  legacyLeaf('economy:economic-foundations:core-concepts', 'price-elasticity-of-demand', 'Price elasticity of demand'),
  legacyLeaf('economy:public-finance:budget-and-fiscal-policy', 'automatic-fiscal-stabilisers', 'Automatic fiscal stabilisers'),
  legacyLeaf('economy:economic-foundations:national-income', 'output-gaps', 'Output gaps'),
  legacyLeaf('history:medieval-india:bhakti-and-sufi-traditions', 'early-sikh-gurus-and-institutions', 'Early Sikh Gurus and institutions'),
  legacyLeaf('polity:rights-principles:fundamental-rights', 'criminal-conviction-protections', 'Protections in criminal convictions'),
  legacyLeaf('csat:basic-numeracy:number-system', 'finite-series-sums', 'Finite series sums', ['CSE']),
  legacyLeaf('current-affairs:sports-culture-recognition:sports', 'tournament-withdrawals', 'Tournament withdrawals'),
  legacyLeaf('geography:physical-geography:condensation-clouds-precipitation-air-masses-fronts-and-cyclones', 'cyclone-name-origins', 'Cyclone naming and name origins'),
  legacyLeaf('polity:defence-and-security:technology-and-platforms', 'coast-guard-vessel-builders', 'Coast Guard vessel builders', defence),
  legacyLeaf('current-affairs:national-affairs:public-institutions-and-appointments', 'financial-expert-committees', 'Financial expert committees'),
  legacyLeaf('current-affairs:national-affairs:public-institutions-and-appointments', 'governance-rankings', 'Governance rankings'),
  legacyLeaf('geography:indian-geography:drainage', 'arid-and-semi-arid-river-basins', 'Arid and semi-arid river basins'),
  legacyLeaf('geography:physical-geography:geomorphic-processes-and-landforms', 'fluvial-sediment-transport', 'Fluvial sediment transport'),
  legacyLeaf('history:modern-india-national-movement:colonial-administration', 'colonial-hill-stations', 'Colonial hill stations'),
  legacyLeaf('history:modern-india-national-movement:social-and-religious-reform', 'orthodox-responses-to-social-reform', 'Orthodox responses to social reform'),
  legacyLeaf('history:medieval-india:marathas-and-regional-powers', 'jat-regional-power', 'Jat regional power'),
  legacyLeaf('csat:basic-numeracy:expressions-and-equations', 'linear-equations-in-one-variable', 'Linear equations in one variable', ['CSE']),
  legacyLeaf('science:physics:heat-and-waves', 'simple-harmonic-motion', 'Simple harmonic motion', sharedScience),
  legacyLeaf('science:physics:heat-and-waves', 'doppler-effect', 'Doppler effect', sharedScience),
  legacyLeaf('science:chemistry:materials-and-applications', 'paints-and-pigments', 'Paints and pigments', sharedScience),
  legacyLeaf('science:physics:modern-physics', 'gas-discharge-emission', 'Gas-discharge emission', sharedScience),
  legacyLeaf('science:chemistry:materials-and-applications', 'water-hardness-and-softening', 'Water hardness and softening', sharedScience),
  legacyLeaf('science:physics:modern-physics', 'matter-waves', 'Matter waves', sharedScience),
  legacyLeaf('science:physics:mechanics', 'surface-and-interfacial-tension', 'Surface and interfacial tension', sharedScience),
  legacyLeaf('science:physics:modern-physics', 'photoelectric-effect', 'Photoelectric effect', sharedScience),
  legacyLeaf('science:physics:atomic-and-nuclear-physics', 'gas-discharge-emission', 'Gas-discharge emission', ['NDA']),
  legacyLeaf('science:physics:atomic-and-nuclear-physics', 'matter-waves', 'Matter waves', ['NDA']),
  legacyLeaf('science:physics:atomic-and-nuclear-physics', 'photoelectric-effect', 'Photoelectric effect', ['NDA']),
  legacyLeaf('science:chemistry:mixtures-solutions-and-colloids', 'water-hardness-and-softening', 'Water hardness and softening', ['NDA']),
  legacyLeaf('history:art-culture:living-heritage', 'national-civic-observances', 'National civic observances', defence),
  legacyLeaf('current-affairs:international-affairs:agreements-and-cooperation', 'international-humanitarian-relief-missions', 'International humanitarian relief missions'),
  legacyLeaf('polity:defence-and-security:security-institutions', 'military-civic-action', 'Military civic action', defence),
  legacyLeaf('polity:defence-and-security:security-institutions', 'ranks-and-organisation', 'Ranks and organisation', defence),
  legacyLeaf('geography:indian-geography:agriculture-and-irrigation', 'green-revolution', 'Green Revolution'),
  legacyLeaf('geography:world-geography:world-resources', 'seaport-functions', 'Seaport functions'),
  legacyLeaf('polity:institutions:union-executive', 'presidential-ordinances', 'Presidential ordinances'),
  legacyLeaf('geography:human-economic-geography:resources-and-land-use', 'shifting-cultivation', 'Shifting cultivation'),
  legacyLeaf('history:medieval-india:mughal-empire', 'mughal-religious-policies', 'Mughal religious policies'),
  legacyLeaf('history:modern-india-national-movement:constitutional-developments', 'colonial-central-legislatures', 'Colonial central legislatures'),
  legacyLeaf('history:ancient-india:indus-valley-civilisation', 'harappan-script', 'Harappan script'),
  legacyLeaf('history:modern-india-national-movement:social-and-religious-reform', 'western-indian-reform-associations', 'Western Indian reform associations'),
  legacyLeaf('history:ancient-india:sangam-age', 'historical-geography-of-tamilakam', 'Historical geography of Tamilakam'),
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
  pdfLeaf('environment/topics/03', 'extremophiles-and-habitat-tolerances', 'Extremophiles and habitat tolerances'),
  pdfLeaf('science/topics/03', 'crop-hybridisation', 'Crop hybridisation', sharedScience),
  pdfLeaf('science/topics/08', 'naval-aviation-systems', 'Naval aviation systems'),
  pdfLeaf('exam-specific/defence-awareness', 'military-aircraft-recognition', 'Military aircraft recognition', defence),
  pdfLeaf('exam-specific/defence-awareness', 'missile-platform-recognition', 'Missile platform recognition', defence),
  pdfLeaf('exam-specific/defence-awareness', 'central-police-and-paramilitary-institutions', 'Central police and paramilitary institutions', ['CDS']),
  pdfLeaf('history/medieval-india/10/painting', 'malwa-sultanate-painting', 'Malwa Sultanate painting'),
  pdfLeaf('history/modern-india/03/colonial-economy', 'colonial-agency-houses', 'Colonial agency houses'),
  pdfLeaf('geography/indian-geography/18', 'linguistic-geography', 'Linguistic geography'),
  pdfLeaf('polity/topics/02', 'sources-of-indian-law', 'Sources of Indian law'),
  pdfLeaf('development/topics/12', 'urban-infrastructure-programmes', 'Urban infrastructure programmes'),
  { id: 'pdf-gs:history/modern-india/art-and-visual-culture', parentId: 'pdf-gs:history/modern-india', label: 'Art and visual culture', kind: 'topic' },
  pdfLeaf('history/modern-india/art-and-visual-culture', 'colonial-painting-and-patronage', 'Colonial painting and patronage'),
  pdfLeaf('history/modern-india/art-and-visual-culture', 'bengal-school-and-nationalist-painting', 'Bengal School and nationalist painting'),
  pdfLeaf('history/modern-india/09', 'colonial-press-regulation', 'Colonial press regulation'),
  pdfLeaf('history/modern-india/13', 'partition-narratives', 'Partition narratives'),
  pdfLeaf('history/modern-india/09', 'colonial-census-and-surveys', 'Colonial census and surveys'),
  pdfLeaf('geography/world-geography/05', 'regional-organisation-headquarters', 'Regional organisation headquarters'),
  pdfLeaf('geography/indian-geography/12', 'road-infrastructure-agencies', 'Road infrastructure agencies'),
  pdfLeaf('polity/topics/17', 'human-rights-commissions', 'Human rights commissions'),
  { id: 'pdf-gs:exam-specific/defence-awareness/subtopic:current-affairs:defence-security:exercises-and-operations:participating-forces', parentId: 'pdf-gs:exam-specific/defence-awareness', label: 'Participating forces', kind: 'subtopic', targets: ['CDS'] },
  pdfLeaf('current-events/topics/12', 'cybersecurity-directions', 'Cybersecurity directions'),
  pdfLeaf('development/topics/18', 'sdg-performance-measurement', 'SDG performance measurement'),
  pdfLeaf('development/topics/03', 'regional-trade-partners', 'Regional trade partners'),
  pdfLeaf('science/topics/03', 'animal-tissues', 'Animal tissues', sharedScience),
  pdfLeaf('science/topics/03', 'aerobic-and-anaerobic-respiration', 'Aerobic and anaerobic respiration', sharedScience),
  pdfLeaf('science/topics/01', 'luminous-and-nonluminous-objects', 'Luminous and non-luminous objects', sharedScience),
  pdfLeaf('science/topics/02', 'metal-reactivity', 'Reactivity of metals', sharedScience),
  pdfLeaf('development/economic-fundamentals', 'production-possibility-frontiers', 'Production possibility frontiers'),
  pdfLeaf('development/economic-fundamentals', 'price-elasticity-of-demand', 'Price elasticity of demand'),
  pdfLeaf('development/topics/05', 'automatic-fiscal-stabilisers', 'Automatic fiscal stabilisers'),
  pdfLeaf('development/topics/01', 'output-gaps', 'Output gaps'),
  pdfLeaf('development/topics/09', 'informal-economy', 'Informal economy'),
  pdfLeaf('history/medieval-india/04', 'early-sikh-gurus-and-institutions', 'Early Sikh Gurus and institutions'),
  pdfLeaf('polity/topics/03/fundamental-rights', 'criminal-conviction-protections', 'Protections in criminal convictions'),
  pdfLeaf('current-events/topics/11', 'tournament-withdrawals', 'Tournament withdrawals'),
  pdfLeaf('geography/physical-geography/17', 'cyclone-name-origins', 'Cyclone naming and name origins'),
  pdfLeaf('exam-specific/defence-awareness', 'coast-guard-vessel-builders', 'Coast Guard vessel builders', defence),
  pdfLeaf('current-events/topics/09', 'financial-expert-committees', 'Financial expert committees'),
  pdfLeaf('current-events/topics/06', 'governance-rankings', 'Governance rankings'),
  pdfLeaf('geography/indian-geography/02/drainage', 'arid-and-semi-arid-river-basins', 'Arid and semi-arid river basins'),
  pdfLeaf('geography/physical-geography/03/geomorphic-processes-and-landforms', 'fluvial-sediment-transport', 'Fluvial sediment transport'),
  { id: 'pdf-gs:history/modern-india/colonial-urban-development', parentId: 'pdf-gs:history/modern-india', label: 'Colonial urban development', kind: 'topic' },
  pdfLeaf('history/modern-india/colonial-urban-development', 'colonial-hill-stations', 'Colonial hill stations'),
  pdfLeaf('history/modern-india/04/social-and-religious-reform', 'orthodox-responses-to-social-reform', 'Orthodox responses to social reform'),
  pdfLeaf('history/medieval-india/07/marathas-and-regional-powers', 'jat-regional-power', 'Jat regional power'),
  pdfLeaf('science/topics/01', 'simple-harmonic-motion', 'Simple harmonic motion', sharedScience),
  pdfLeaf('science/topics/01', 'doppler-effect', 'Doppler effect', sharedScience),
  pdfLeaf('science/topics/02', 'paints-and-pigments', 'Paints and pigments', sharedScience),
  pdfLeaf('science/topics/01', 'gas-discharge-emission', 'Gas-discharge emission', sharedScience),
  pdfLeaf('science/topics/02', 'water-hardness-and-softening', 'Water hardness and softening', sharedScience),
  pdfLeaf('science/topics/01', 'matter-waves', 'Matter waves', sharedScience),
  pdfLeaf('science/topics/01', 'surface-and-interfacial-tension', 'Surface and interfacial tension', sharedScience),
  pdfLeaf('science/topics/01', 'photoelectric-effect', 'Photoelectric effect', sharedScience),
  pdfLeaf('exam-specific/significant-days-and-themes', 'national-civic-observances', 'National civic observances', defence),
  pdfLeaf('current-events/topics/18', 'international-humanitarian-relief-missions', 'International humanitarian relief missions'),
  pdfLeaf('exam-specific/defence-awareness', 'military-civic-action', 'Military civic action', defence),
  pdfLeaf('geography/indian-geography/09', 'green-revolution', 'Green Revolution'),
  { id: 'pdf-gs:polity/political-theory', parentId: 'subject:pdf-gs:polity', label: 'Political theory', kind: 'head' },
  pdfLeaf('polity/political-theory', 'political-ideologies', 'Political ideologies'),
  pdfLeaf('polity/political-theory', 'models-of-democracy', 'Models of democracy'),
  pdfLeaf('polity/political-theory', 'principles-of-social-justice', 'Principles of social justice'),
  pdfLeaf('geography/world-geography/01', 'seaport-functions', 'Seaport functions'),
  pdfLeaf('polity/topics/05', 'presidential-ordinances', 'Presidential ordinances'),
  pdfLeaf('development/topics/10', 'shifting-cultivation', 'Shifting cultivation'),
  pdfLeaf('history/medieval-india/11', 'mughal-religious-policies', 'Mughal religious policies'),
  pdfLeaf('history/modern-india/09', 'colonial-central-legislatures', 'Colonial central legislatures'),
  pdfLeaf('history/ancient-india/01', 'harappan-script', 'Harappan script'),
  pdfLeaf('history/modern-india/04/social-and-religious-reform', 'western-indian-reform-associations', 'Western Indian reform associations'),
  pdfLeaf('history/ancient-india/07', 'historical-geography-of-tamilakam', 'Historical geography of Tamilakam'),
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
