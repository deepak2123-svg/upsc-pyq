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
type Members = [cse:string[],capf:string[],cds:string[],nda:string[]];
type ExplorerNode = [
  label:string,
  kind:number,
  subject:number,
  parent:number|null,
  order:number,
  counts:Counts,
  members:Members|null,
  legacy:boolean,
  questionCount?:number,
];

/** Keep the full compatibility memberships but encode catalogue IDs only once. */
export type CompactExplorerInventory = Omit<ExplorerInventory,'nodes'> & {
  scopeIds:string[];
  packedNodes:ExplorerNode[];
};

export type PageExplorerInventory = Omit<CompactExplorerInventory, 'questionYearsById'> & {
  questionIdsByYear: [year: number, ids: string[]][];
};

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

export function compactExplorerPage({ questionYearsById, ...inventory }: CompactExplorerInventory): PageExplorerInventory {
  const idsByYear = new Map<number, string[]>();
  for (const [id, year] of Object.entries(questionYearsById)) {
    const group = idsByYear.get(year);
    if (group) group.push(id);
    else idsByYear.set(year, [id]);
  }
  return { ...inventory, questionIdsByYear: [...idsByYear] };
}

export function unpackExplorerInventory(inventory:ExplorerInventory|CompactExplorerInventory|PageExplorerInventory):ExplorerInventory {
  if (!('packedNodes' in inventory)) return inventory;
  if ('questionIdsByYear' in inventory) {
    const { questionIdsByYear, ...packed } = inventory;
    const questionYearsById = Object.fromEntries(questionIdsByYear.flatMap(([year, ids]) => ids.map(id => [id, year])));
    inventory = { ...packed, questionYearsById };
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
