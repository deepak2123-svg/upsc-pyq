import type {PracticeInventoryNode, SubjectPracticeInventory} from './pyq-catalog';
import type {PreparationExam, PreparationView} from './preparation-exams';

type ExplorerInventory = SubjectPracticeInventory & {
  preparationExam?: PreparationExam;
  preparationViews?: PreparationView[];
};

export function preparationExplorerHref(exam: PreparationExam, viewId: string, revision?: string, refresh = false) {
  const params = new URLSearchParams({ preparationExam: exam, format: "compact", viewId });
  if (revision) params.set("rev", revision);
  if (refresh) params.set("refresh", "1");
  return "/api/pyqs/inventory?" + params.toString();
}

const kinds = ['head','topic','subtopic'] as const;
type Counts = [cse:number,capf:number,cds:number,nda:number];
type Members<Id> = [cse:Id[],capf:Id[],cds:Id[],nda:Id[]];
type ExplorerNode<Id = string> = [
  label:string,
  kind:number,
  subject:number,
  parent:number|null,
  order:number,
  counts:Counts,
  members:Members<Id>|null,
  legacy:boolean,
  questionCount?:number,
];

/** Keep the full compatibility memberships but encode catalogue IDs only once. */
export type CompactExplorerInventory = Omit<ExplorerInventory,'nodes'> & {
  scopeIds:string[];
  packedNodes:ExplorerNode[];
};

export type PageExplorerInventory = Omit<CompactExplorerInventory, 'questionYearsById' | 'packedNodes'> & {
  questionIdsByYear: [year: number, ids: string[]][];
  packedNodes: ExplorerNode<number | string>[];
};

function mapNodeMembers<SourceId, TargetId>(
  [label, kind, subject, parent, order, counts, members, legacy, ...questionCount]: ExplorerNode<SourceId>,
  mapId: (id: SourceId) => TargetId,
): ExplorerNode<TargetId> {
  const mapped: Members<TargetId> | null = members && [
    members[0].map(mapId), members[1].map(mapId), members[2].map(mapId), members[3].map(mapId),
  ];
  return [label, kind, subject, parent, order, counts, mapped, legacy, ...questionCount];
}

export function packExplorerInventory(inventory:ExplorerInventory):CompactExplorerInventory {
  const scopeIds = [...inventory.subjects.map(subject=>subject.id),...inventory.nodes.map(node=>node.id)];
  const index = new Map(scopeIds.map((id,position)=>[id,position]));
  const {nodes,...metadata} = inventory;
  return {
    ...metadata,scopeIds,packedNodes:nodes.map(node=>{
      const counts = node.examCounts;
      const members = node.questionIdsByExam;
      const packed:ExplorerNode = [
        node.label,kinds.indexOf(node.kind),index.get(node.subjectId)!,node.parentId ? index.get(node.parentId)! : null,node.order,
        [counts.CSE,counts.CAPF,counts.CDS,counts.NDA],
        members ? [members.CSE,members.CAPF,members.CDS,members.NDA] : null,
        node.legacyOnly===true,
      ];
      if (node.questionCount!==counts.CSE+counts.CAPF+counts.CDS+counts.NDA) packed.push(node.questionCount);
      return packed;
    }),
  };
}

export function compactExplorerPage({ questionYearsById, packedNodes, ...inventory }: CompactExplorerInventory): PageExplorerInventory {
  const idsByYear = new Map<number, string[]>();
  for (const [id, year] of Object.entries(questionYearsById)) {
    const group = idsByYear.get(year);
    if (group) group.push(id);
    else idsByYear.set(year, [id]);
  }
  const questionIdsByYear = [...idsByYear];
  // The initial page already carries every dated ID in its year groups.
  const ids = questionIdsByYear.flatMap(([, group]) => group);
  const idIndex = new Map(ids.map((id, index) => [id, index]));
  return {
    ...inventory,
    questionIdsByYear,
    packedNodes: packedNodes.map(row => mapNodeMembers(row, id => idIndex.get(id) ?? id)),
  };
}

export function unpackExplorerInventory(inventory:ExplorerInventory|CompactExplorerInventory|PageExplorerInventory):ExplorerInventory {
  if (!('packedNodes' in inventory)) return inventory;
  if ('questionIdsByYear' in inventory) {
    const { questionIdsByYear, packedNodes, ...packed } = inventory;
    const years = questionIdsByYear.flatMap(([year, ids]) => ids.map(id => [id, year] as const));
    const ids = years.map(([id]) => id);
    inventory = {
      ...packed,
      questionYearsById: Object.fromEntries(years),
      packedNodes: packedNodes.map(row => mapNodeMembers(row, id => typeof id === 'number' ? ids[id] : id)),
    };
  }
  const {scopeIds,packedNodes,...metadata} = inventory;
  const nodes = packedNodes.map((row,position):PracticeInventoryNode=>{
    const [label,kind,subject,parent,order,[CSE,CAPF,CDS,NDA],members,legacy,questionCount] = row;
    return {
      id:scopeIds[metadata.subjects.length+position],
      label,kind:kinds[kind],subjectId:scopeIds[subject],parentId:parent===null?undefined:scopeIds[parent],order,
      examCounts:{CSE,CAPF,CDS,NDA},questionCount:questionCount??CSE+CAPF+CDS+NDA,
      ...(members ? {questionIdsByExam:{CSE:members[0],CAPF:members[1],CDS:members[2],NDA:members[3]}} : {}),
      ...(legacy ? {legacyOnly:true} : {}),
    };
  });
  return {...metadata,nodes};
}
