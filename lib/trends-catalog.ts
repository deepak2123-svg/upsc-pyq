import {combinedQuestions} from './combined-question-bank';
import {getPreparationInventory,preparationPathResolver} from './preparation-catalog';
import {isReviewedPdfGeographyPlacement} from './prelims-pdf-projection';
import {reviewedThematicLeaves} from './thematic-placement-releases';
import {PREPARATION_EXAMS,type PreparationExam} from './preparation-exams';
import {questionEligible} from './question-review';
import {historicalPyqQuestions,type PyqQuestion} from './pyq-catalog';
import {getCapfSourceQuestionPath} from './capf-source-catalog';
import { csePaperName } from './cse-paper';
import {NDA_COMBINED_SESSION,type PyqExam} from './pyq-exams';

export type TrendQuestion={exam:PyqExam;paper:string;branch:string;component:string;subcomponent:string;term:string;year:number;subject:string;topic:string;subtopic:string;taxonomyId?:string|null;studyPath?:string;componentStudyPath?:string;count:number};
type ThematicPlacement={paper:string;branch:string;component:string;subcomponent:string;studyPath?:string;componentStudyPath?:string;path?:ReturnType<ReturnType<typeof preparationPathResolver>>};
const questionsById = new Map(historicalPyqQuestions.map(question=>[question.id,question]));

function thematicPlacements(){
 const placements=new Map<string,ThematicPlacement>();
 for(const exam of PREPARATION_EXAMS){
  const inventory=getPreparationInventory(exam),nodes=new Map(inventory.nodes.map(node=>[node.id,node]));
  const resolve=preparationPathResolver(inventory);
  const primaryPaths=exam==='CSE'||exam==='NDA' ? new Map(combinedQuestions
   .filter(question=>question.exam===exam&&(exam==='CSE'||question.preparationScope==='maths'))
   .map(question=>[question.id,resolve(question as PyqQuestion)])) : undefined;
  const subjects=new Map(inventory.subjects.map(subject=>[subject.id,subject.label]));
  for(const leaf of inventory.nodes.filter(node=>node.kind==='subtopic'&&!node.legacyOnly)){
   const view=inventory.preparationViews.find(item=>item.subjectIds.includes(leaf.subjectId));
   if(!view)continue;
   const path=[leaf];
   let node=leaf;
   while(node.parentId&&node.parentId!==leaf.subjectId){const parent=nodes.get(node.parentId);if(!parent)break;path.unshift(parent);node=parent;}
   const singleSubject=view.subjectIds.length===1;
   // The NDA Mathematics head groups the whole paper. Its chapters are the
   // dimensions compared in Trends, with the selected leaf as the drilldown.
   const mathsChapter=view.id==='nda-maths'?path.find(item=>item.kind==='topic'):undefined;
   const component=mathsChapter?.label??(singleSubject?(path[0]?.label||leaf.label):(subjects.get(leaf.subjectId)||leaf.label));
   const subcomponent=mathsChapter?leaf.label:singleSubject?(path[1]?.label||path[0]?.label||leaf.label):(path[0]?.label||leaf.label);
   const studyNode=mathsChapter?leaf:singleSubject?path[1]??path[0]:path[0];
   const linksToPreparation = exam === 'CSE' || exam === 'CDS' || (exam === 'NDA' && view.id === 'nda-maths');
   const studyPrefix='/prepare/'+exam+'?view='+view.id+'&scope=';
   const studyPath=linksToPreparation&&studyNode?studyPrefix+encodeURIComponent(studyNode.id):undefined;
   const componentStudyPath=mathsChapter?studyPrefix+encodeURIComponent(mathsChapter.id):undefined;
   const placement={paper:view.paper,branch:exam==='NDA'&&view.paper==='GAT'?view.label:'All',component,subcomponent,studyPath,componentStudyPath};
   for(const questionId of leaf.questionIdsByExam?.[exam]||[]){
    const key=`${exam}:${questionId}`;
    const reviewed = reviewedThematicLeaves(inventory, questionId).find(row=>row.viewId===view.id&&row.role==='primary');
    const question = questionsById.get(questionId);
    const path=primaryPaths?.get(questionId) ?? (question && isReviewedPdfGeographyPlacement(questionId,leaf.id) ? resolve(question) : undefined);
    if (reviewed?.leafId===leaf.id && question && (!question.sourcePaperName || question.sourcePaperName===view.paper)) {
      placements.set(key,{...placement,path:resolve(question,{viewId:view.id,scopeIds:[leaf.id]})});
    } else if (!reviewed && leaf.id===path?.subtopicId) placements.set(key,{...placement,path});
    else if(!placements.has(key)) placements.set(key,placement);
   }
  }
 }
 return placements;
}

function termOf(question:{exam:string;paper:string}){
 if(question.exam==='NDA' && question.paper===NDA_COMBINED_SESSION+' Mathematics')return NDA_COMBINED_SESSION;
 if(question.exam==='NDA')return /(^|\s|·)II(\s|·|$)/.test(question.paper)?'II':'I';
 if(question.exam==='CDS')return question.paper==='2'||/(^|\s|·)II(\s|·|$)/.test(question.paper)?'II':'I';
 return '—';
}
function paperOf(question:{exam:string;paper:string;subject:string}){
 if(question.exam==='NDA')return /math/i.test(`${question.paper} ${question.subject}`)?'Mathematics':'GAT';
 if(question.exam==='CDS'){
  if(/english/i.test(question.subject))return 'English';
  if(/math/i.test(question.subject))return 'Elementary Mathematics';
  return 'General Knowledge';
 }
 if(question.exam==='CSE')return csePaperName(question.paper);
 return 'Paper I';
}
function branchOf(question:{exam:string;subject:string}){
 if(question.exam!=='NDA')return 'All';
 if(question.subject==='English')return 'English';
 if(question.subject==='Science & Technology')return 'Science';
 return 'GS';
}

export function getTrendQuestions():TrendQuestion[]{
 const placements=thematicPlacements();
 const rows=new Map<string,TrendQuestion>();
 for(const question of combinedQuestions){
  if(!questionEligible(question.id) || question.originalPaperOnly)continue;
  const placement=PREPARATION_EXAMS.includes(question.exam as PreparationExam)?placements.get(`${question.exam}:${question.id}`):undefined;
  const capfPath = question.exam === 'CAPF' ? getCapfSourceQuestionPath(question as PyqQuestion) : undefined;
  const studyPath = capfPath ? '/exams/CAPF?scope=' + encodeURIComponent(capfPath.topicId) : placement?.studyPath;
  const path = capfPath ?? placement?.path;
  const row:TrendQuestion={exam:question.exam as PyqExam,paper:question.sourcePaperName||placement?.paper||paperOf(question),branch:placement?.branch||branchOf(question),component:capfPath?.subject||placement?.component||question.subject,subcomponent:capfPath?.topic||placement?.subcomponent||question.taxonomyChapter||question.topic||question.subject,term:termOf(question),year:question.year,
   subject:path?.subject||question.subject,topic:path?.topic||question.taxonomyChapter||question.topic||question.subject,
   subtopic:path?.subtopic||question.taxonomySubtopic||question.subtopic||question.topic||question.subject,
   taxonomyId:path?.subtopicId||question.taxonomyId,studyPath,count:1};
  if(placement?.componentStudyPath) row.componentStudyPath=placement.componentStudyPath;
  const key=[row.exam,row.paper,row.branch,row.component,row.subcomponent,row.term,row.year,row.subject,row.topic,row.subtopic].join('\u0000');
  const existing=rows.get(key);if(existing)existing.count++;else rows.set(key,row);
 }
 return [...rows.values()];
}
