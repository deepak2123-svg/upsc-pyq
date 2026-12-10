import syllabus from '../content/taxonomy/prelims-pdf-v1.json' with {type:'json'};
import crosswalk from '../content/taxonomy/prelims-pdf-crosswalk.json' with {type:'json'};
import reviewedDecisions from '../content/taxonomy/prelims-pdf-decisions.json' with {type:'json'};
import cseGsCorrections from '../content/taxonomy/cse-gs-placement-corrections.json' with {type:'json'};
import geographyCorrections from '../content/taxonomy/prelims-geography-placement-corrections.json' with {type:'json'};
import {prelimsPaths, subjectScopeKey} from './prelims-taxonomy.ts';
import type {ExamCounts, PracticeInventoryNode, PracticeSubject, PyqExam, PyqQuestion} from './pyq-catalog';
import type {PreparationExam} from './preparation-exams';
import type {PreparationInventory} from './preparation-catalog';
import { thematicSyllabusAdditions } from './preparation-thematic-refinements';
import { PYQ_EXAMS } from './pyq-exams';

export const PDF_GS_VIEW: Record<PreparationExam, string> = {NDA:'nda-gs', CDS:'cds-gk', CSE:'cse-gs'};
export const PDF_GS_VERSION = syllabus.version;
const priority = ['geography','history'];
const displayHeadings = [
  ...priority.flatMap(id=>syllabus.headings.filter(heading=>heading.id===id)),
  ...syllabus.headings.filter(heading=>!priority.includes(heading.id)),
];
const sourceExams = ['CSE','CDS','NDA'] as const;
const zero = (): ExamCounts => ({CSE:0, CAPF:0, CDS:0, NDA:0});
const empty = (): Record<PyqExam,string[]> => ({CSE:[], CAPF:[], CDS:[], NDA:[]});
const slug = (value:string) => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
type ReviewedPdfPlacement = {topicId:string;fineLabel:string;primary?:boolean};
type ReviewedPdfDecision = {questionId:string;expectedSourceTextHash:string;placements:ReviewedPdfPlacement[];retainCrosswalk?:boolean};
const pdfDecisions = new Map((reviewedDecisions.records as ReviewedPdfDecision[]).map(row=>[row.questionId,row]));
const reviewedLeafId = ({topicId,fineLabel}:ReviewedPdfPlacement) => 'pdf-gs:'+topicId+'/reviewed/'+slug(fineLabel);
type CseGsCorrection = {
  expectedSourceTextHash:string;
  previousLeafId:string;
  topicId:string;
  leafId?:string;
  fineLabel?:string;
  retainPrevious?:boolean;
};
const cseCorrections = new Map<string,CseGsCorrection>(Object.entries(cseGsCorrections.records));
const correctedLeafId = (row:CseGsCorrection) => row.leafId ?? reviewedLeafId({topicId:row.topicId,fineLabel:row.fineLabel!});

export function reviewedPdfPrimaryLeaf(questionId:string) {
  const correction = cseCorrections.get(questionId);
  if (correction) return correctedLeafId(correction);
  const primary = pdfDecisions.get(questionId)?.placements.find(placement=>placement.primary);
  return primary && reviewedLeafId(primary);
}

export function wasCseGsPlacementSubject(questionId:string, subjectId:string) {
  const previousLeafId = cseCorrections.get(questionId)?.previousLeafId;
  return previousLeafId?.split('/')[0].replace('pdf-gs:', 'subject:pdf-gs:') === subjectId;
}

const geographyMoves = new Map(Object.entries(geographyCorrections.moves));
const geographyLabels: Readonly<Record<string, string>> = geographyCorrections.reviewedLeafLabels;
const physicalGeographyId = 'pdf-gs:geography/physical-geography';
const earthMotionsId = physicalGeographyId+'/20';

export function wasPdfGeographyPlacementSubject(questionId: string, subjectId: string) {
  const previousLeafId = geographyMoves.get(questionId)?.from;
  return previousLeafId?.split('/')[0].replace('pdf-gs:', 'subject:pdf-gs:') === subjectId;
}

export function isReviewedPdfGeographyPlacement(questionId: string, leafId: string) {
  return geographyMoves.get(questionId)?.to === leafId
    || Object.hasOwn(geographyCorrections.earthMotionLeaves, leafId)
    || Object.hasOwn(geographyLabels, leafId);
}

function applyGeographyCorrections(
  projected: Map<string, PracticeInventoryNode>,
  questions: ReadonlyMap<string, PyqQuestion>,
  scopeRedirects: Record<string, string>,
) {
  const parent = projected.get(physicalGeographyId)!;
  if (projected.has(earthMotionsId)) throw new Error('Duplicate Geography topic: '+earthMotionsId);
  projected.set(earthMotionsId, {
    id:earthMotionsId, label:'Earth’s motions and seasons', kind:'topic', subjectId:parent.subjectId,
    parentId:parent.id, order:20, questionCount:0, examCounts:zero(),
  });
  for (const [id, label] of Object.entries(geographyCorrections.earthMotionLeaves)) {
    const leaf = projected.get(id);
    if (leaf?.kind !== 'subtopic' || leaf.parentId !== physicalGeographyId+'/08') {
      throw new Error('Previous Earth motions placement changed: '+id);
    }
    projected.set(id, {...leaf, label, parentId:earthMotionsId});
  }
  for (const chapter of ['universe-solar-system-shape-and-size-of-earth','latitudes-longitudes-time-and-motions-of-the-earth']) {
    scopeRedirects[physicalGeographyId+'/08/'+chapter] = earthMotionsId;
  }
  for (const [id, move] of geographyMoves) {
    const question = questions.get(id);
    if (!question || question.sourceTextHash !== move.sourceTextHash) throw new Error('Source changed for reviewed Geography correction: '+id);
    const before = projected.get(move.from)?.questionIdsByExam?.[question.exam];
    const after = projected.get(move.to)?.questionIdsByExam?.[question.exam];
    if (!before?.includes(id) || !after) throw new Error('Invalid reviewed Geography correction: '+id);
    before.splice(before.indexOf(id),1);
    if (!after.includes(id)) after.push(id);
  }
}

function catalogueLeafId(path:typeof prelimsPaths[number]) {
  return ['subtopic',subjectScopeKey(path.subject),slug(path.head),slug(path.chapter),slug(path.subtopic)].join(':');
}

const rules: Readonly<Record<string,string>> = crosswalk;
const concepts = new Map(prelimsPaths.map(path => {
  const chapterId = path.id.slice(0,path.id.lastIndexOf('/'));
  return [catalogueLeafId(path), {chapter:path.chapter, chapterId, topic:rules[path.id] ?? rules[chapterId] ?? rules[chapterId.slice(0,chapterId.lastIndexOf('/'))]}];
}));

const worldHistory = {label:'World History', prefix:'subtopic:history:world-history:'};
const booksAndAuthors = {label:'Books and Authors', prefix:'subtopic:current-affairs:sports-culture-recognition:books-and-authors:'};
const examTopics = [
  worldHistory,
  {label:'Defence Awareness', prefix:'subtopic:current-affairs:defence-security:'},
  booksAndAuthors,
  {label:'Culture and Heritage Recognition', prefix:'subtopic:current-affairs:sports-culture-recognition:culture-and-heritage-recognition:'},
  {label:'Significant Days and Themes', prefix:'subtopic:current-affairs:sports-culture-recognition:personalities-and-commemorations:significant-days-and-themes'},
  {label:'International Institutions', prefix:'subtopic:international-relations-organisations:international-institutions:'},
  {label:'External Sector', prefix:'subtopic:economy:external-sector:'},
  {label:'Urban Geography'},
  {label:'Industrial Geography'},
  {label:'Agricultural Geography'},
  {label:'Language Geography'},
  {label:'Economic Foundations'},
  {label:'International Headlines'},
];

const editorialModernIndiaTopic = {
  id: 'history/modern-india/chronology-of-indian-social-movements',
  label: 'Chronology of Indian social movements',
};
const editorialProjectedLeafIds: Readonly<Record<string, string>> = {
  'subtopic:economy:development:development-policy:official-statistics-and-national-surveys':
    'pdf-gs:development/topics/02/reviewed/official-statistics-and-national-surveys',
  'subtopic:economy:money-banking:banking-system:financial-cycles-and-aggregate-credit-indicators':
    'pdf-gs:development/topics/06/reviewed/financial-cycles-and-aggregate-credit-indicators',
  'subtopic:current-affairs:defence-security:military-literature:military-books-and-authors':
    'pdf-gs:exam-specific/defence-awareness/reviewed/military-books-and-authors',
};

function markCounts(subjects:PracticeSubject[], nodes:PracticeInventoryNode[]) {
  const byId = new Map([...subjects,...nodes].map(node=>[node.id,node]));
  const counts = new Map<string,Map<string,PyqExam>>();
  for (const node of nodes) {
    if (!node.questionIdsByExam) continue;
    for (let ancestor = byId.get(node.id); ancestor; ancestor = 'parentId' in ancestor && typeof ancestor.parentId==='string' ? byId.get(ancestor.parentId) : undefined) {
      const ids = counts.get(ancestor.id) ?? new Map<string,PyqExam>();
      for (const source of PYQ_EXAMS) {
        for (const id of node.questionIdsByExam[source]) ids.set(id,source);
      }
      counts.set(ancestor.id,ids);
    }
  }
  for (const [id, questionIds] of counts) {
    const node = byId.get(id)!;
    const examCounts = zero();
    for (const exam of questionIds.values()) examCounts[exam]++;
    node.examCounts = examCounts;
    node.questionCount = questionIds.size;
  }
}

export function pdfGsSubjectIds(inventory:PreparationInventory) {
  return new Set(inventory.preparationViews.find(view=>view.id===PDF_GS_VIEW[inventory.preparationExam])?.subjectIds);
}

export function projectPdfGs(
  base:PreparationInventory,
  sourceIds:ReadonlyMap<PreparationExam,ReadonlySet<string>>,
  reviewedScienceTransfers:ReadonlySet<string>,
  questions:ReadonlyMap<string,PyqQuestion>,
):PreparationInventory {
  const target = base.preparationExam;
  const originalGs = pdfGsSubjectIds(base);
  const visibleGsLeaves = base.nodes.filter(node =>
    node.kind === 'subtopic' && !node.legacyOnly && originalGs.has(node.subjectId));
  const previouslyAllowed = new Set(visibleGsLeaves.flatMap(node => Object.values(node.questionIdsByExam ?? {}).flat()));
  const subjects = base.subjects.map(subject=>originalGs.has(subject.id) ? {...subject,legacyOnly:true} : subject);
  const nodes = base.nodes.flatMap(node=>{
    if (!originalGs.has(node.subjectId)) return [node];
    if (node.kind !== 'subtopic' || !node.questionCount) return [];
    // Exact old leaf sets support existing saved paths and source eligibility.
    return [{...node,parentId:node.subjectId,legacyOnly:true}];
  });
  const publishedSubjects:PracticeSubject[] = [];
  const projected = new Map<string,PracticeInventoryNode>();
  const topicNodes = new Map<string,PracticeInventoryNode>();
  const scopeRedirects:Record<string,string> = {...base.scopeRedirects};
  for (const heading of displayHeadings) {
    const subjectId = 'subject:pdf-gs:'+heading.id;
    publishedSubjects.push({id:subjectId,label:heading.label,examCounts:zero(),questionCount:0});
    for (const [groupIndex,group] of heading.groups.entries()) {
      const groupId = 'pdf-gs:'+heading.id+'/'+group.id;
      if (group.label) {
        projected.set(groupId,{id:groupId,label:group.label,kind:'head',subjectId,parentId:subjectId,order:groupIndex+1,examCounts:zero(),questionCount:0});
      }
      for (const [index,topic] of group.topics.entries()) {
        const id = 'pdf-gs:'+topic.id;
        const node:PracticeInventoryNode = {id,label:topic.label,kind:group.label?'topic':'head',subjectId,parentId:group.label?groupId:subjectId,order:index+1,examCounts:zero(),questionCount:0};
        projected.set(id,node);
        topicNodes.set(topic.id,node);
      }
    }
  }
  const modernIndia = projected.get('pdf-gs:history/modern-india')!;
  const chronology = {
    id: 'pdf-gs:' + editorialModernIndiaTopic.id, label: editorialModernIndiaTopic.label,
    subjectId: modernIndia.subjectId, parentId: modernIndia.id, order: 17, kind: 'topic' as const,
    examCounts: zero(), questionCount: 0,
  };
  projected.set(chronology.id, chronology);
  topicNodes.set(editorialModernIndiaTopic.id, chronology);

  for (const row of pdfDecisions.values()) {
    if (questions.get(row.questionId)?.sourceTextHash!==row.expectedSourceTextHash) throw new Error('Source changed for reviewed PDF syllabus placement: '+row.questionId);
  }
  const baseNodes = new Map(base.nodes.map(node=>[node.id,node]));
  const examSubjectId = 'subject:pdf-gs:exam-specific';
  function seedExamTopic(extra:typeof examTopics[number]) {
    const id = 'pdf-gs:exam-specific/'+slug(extra.label);
    const topic:PracticeInventoryNode = projected.get(id) ?? {id,label:extra.label,kind:'head',subjectId:examSubjectId,parentId:examSubjectId,order:examTopics.indexOf(extra)+1,examCounts:zero(),questionCount:0};
    projected.set(id,topic);
    return topic;
  }
  for (const source of visibleGsLeaves) {
    if (!source.questionIdsByExam) continue;
    const concept = concepts.get(source.id);
    let topic = concept?.topic ? topicNodes.get(concept.topic) : undefined;
    const members = empty();
    if (topic) {
      const isScience = topic.subjectId.endsWith(':science');
      for (const exam of sourceExams) {
        members[exam] = source.questionIdsByExam[exam].filter(id => {
          const decision = pdfDecisions.get(id);
          return (!decision || decision.retainCrosswalk) && (sourceIds.get(exam)?.has(id)
            || (isScience && target !== 'NDA' && reviewedScienceTransfers.has(target+':'+id)));
        });
      }
      // CAPF has no preparation target of its own. Reuse the eligible CAPF
      // members of this target's exact source leaf when it has a PDF crosswalk.
      members.CAPF = source.questionIdsByExam.CAPF.filter(id => {
        const decision = pdfDecisions.get(id);
        return !decision || decision.retainCrosswalk;
      });
    } else if (target !== 'CSE') {
      const extra = examTopics.find(item=>item.prefix && source.id.startsWith(item.prefix));
      if (!extra) continue;
      members[target] = source.questionIdsByExam[target].filter(id=>!pdfDecisions.has(id) && sourceIds.get(target)?.has(id));
      if (!members[target].length && !editorialProjectedLeafIds[source.id]) continue;
      topic = seedExamTopic(extra);
    } else {
      continue;
    }
    // Retain all reviewed filter definitions, including currently empty topics.
    const oldChapter = baseNodes.get(source.parentId ?? '');
    const chapterLabel = concept?.chapter ?? oldChapter?.label;
    let parentId = topic.id;
    if (chapterLabel && slug(chapterLabel)!==slug(topic.label) && !editorialProjectedLeafIds[source.id]) {
      const chapterId = topic.id+'/'+slug(chapterLabel);
      // A source chapter can contribute separate subtopics to several Geography folders.
      if (topic.subjectId === 'subject:pdf-gs:geography') {
        scopeRedirects[chapterId] = topic.id;
      } else {
        parentId = chapterId;
        if (!projected.has(parentId)) {
          projected.set(parentId,{id:parentId,label:chapterLabel,kind:'topic',subjectId:topic.subjectId,parentId:topic.id,order:oldChapter?.order??100,questionCount:0,examCounts:zero()});
        }
      }
    }
    const id = editorialProjectedLeafIds[source.id] ?? topic.id+'/'+source.id;
    projected.set(id,{id,label:source.label,kind:'subtopic',subjectId:topic.subjectId,parentId,order:source.order,questionIdsByExam:members,questionCount:0,examCounts:zero()});
  }

  for (const row of pdfDecisions.values()) {
    const question = questions.get(row.questionId)!;
    const exam = question.exam;
    if (exam === 'CAPF' || !sourceIds.get(exam)?.has(question.id) || !previouslyAllowed.has(question.id)) continue;
    for (const placement of row.placements) {
      const extra = examTopics.find(item=>slug(item.label)===placement.topicId);
      const pdfTopic = topicNodes.get(placement.topicId);
      if (!pdfTopic && !extra) throw new Error('Unknown reviewed PDF topic: '+placement.topicId);
      const topic = pdfTopic ?? (extra && target===exam && target!=='CSE' ? seedExamTopic(extra) : undefined);
      if (!topic) continue;
      const id = topic.id+'/reviewed/'+slug(placement.fineLabel);
      const node:PracticeInventoryNode = projected.get(id) ?? {id,label:geographyLabels[id] ?? placement.fineLabel,kind:'subtopic',subjectId:topic.subjectId,parentId:topic.id,order:100,examCounts:zero(),questionCount:0,questionIdsByExam:empty()};
      node.questionIdsByExam![exam].push(question.id);
      projected.set(id,node);
    }
  }

  for (const [questionId, correction] of target === 'CSE' ? cseCorrections : []) {
    const question = questions.get(questionId);
    if (question?.exam !== 'CSE' || question.sourceTextHash !== correction.expectedSourceTextHash) {
      throw new Error('Source changed for reviewed CSE GS correction: '+questionId);
    }
    const previous = projected.get(correction.previousLeafId);
    const previousMembers = previous?.questionIdsByExam?.CSE;
    if (!previousMembers?.includes(questionId)) throw new Error('Previous CSE GS placement changed: '+questionId);
    const topic = topicNodes.get(correction.topicId);
    const id = correctedLeafId(correction);
    const leaf = projected.get(id) ?? (topic && correction.fineLabel ? {
      id,label:correction.fineLabel,kind:'subtopic' as const,subjectId:topic.subjectId,parentId:topic.id,
      order:100,examCounts:zero(),questionCount:0,questionIdsByExam:empty(),
    } : undefined);
    if (!topic || !leaf?.questionIdsByExam || !id.startsWith(topic.id+'/')) {
      throw new Error('Unknown corrected CSE GS placement: '+questionId);
    }
    if (!correction.retainPrevious) previousMembers.splice(previousMembers.indexOf(questionId),1);
    if (!leaf.questionIdsByExam.CSE.includes(questionId)) leaf.questionIdsByExam.CSE.push(questionId);
    projected.set(id,leaf);
  }

  applyGeographyCorrections(projected, questions, scopeRedirects);

  // A reviewed World History placement may come from a different source exam.
  if (target !== 'CSE') seedExamTopic(worldHistory);
  if (target === 'CDS') seedExamTopic(booksAndAuthors);
  const parents = new Set([...projected.values()].map(node=>node.parentId));
  for (const topic of topicNodes.values()) {
    if (!parents.has(topic.id)) {
      const id = topic.id+'/scope';
      projected.set(id,{...topic,id,kind:'subtopic',parentId:topic.id,questionIdsByExam:empty()});
    }
  }
  if (target !== 'CSE' || parents.has(examSubjectId)) {
    publishedSubjects.push({id:examSubjectId,label:target+'-specific topics',questionCount:0,examCounts:zero()});
  }
  const addedNodes = [...projected.values()];
  addedNodes.push(...thematicSyllabusAdditions(target, 'pdf', publishedSubjects, addedNodes));
  markCounts(publishedSubjects,addedNodes);
  return {
    ...base,
    scopeRedirects,
    taxonomyVersion: base.taxonomyVersion+':capf-gs:geography-review-2026-12:'+PDF_GS_VERSION,
    preparationViews:base.preparationViews.map(view=> view.id===PDF_GS_VIEW[target] ? {...view,subjectIds:publishedSubjects.map(subject=>subject.id)} : view),
    subjects:[...publishedSubjects,...subjects],
    nodes:[...addedNodes,...nodes],
    links:[...addedNodes,...nodes].map(node=>({source:node.parentId!,target:node.id,subjectId:node.subjectId,questionCount:node.questionCount,examCounts:node.examCounts})),
  };
}
