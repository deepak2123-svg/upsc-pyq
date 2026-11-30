import {build} from 'esbuild';
import {mkdtemp, rmdir, unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import decisions from '../content/taxonomy/prelims-pdf-decisions.json' with {type:'json'};
import rechecks from '../content/audits/prelims-pdf-rule-rechecks.json' with {type:'json'};
import crosswalk from '../content/taxonomy/prelims-pdf-crosswalk.json' with {type:'json'};
import pilot from '../content/audits/prelims-pdf-pilot.json' with {type:'json'};

const directory = await mkdtemp(join(tmpdir(),'upscpuraan-pdf-audit-'));
const bundle = join(directory,'catalogue.cjs');
let data;
try {
  await build({
    stdin:{
      contents:`export * from './lib/preparation-catalog.ts';
        export {getQuestionPaths,historicalPyqQuestions} from './lib/pyq-catalog.ts';
        export {questionReview,questionEligible} from './lib/question-review.ts';
        export {PDF_GS_VIEW} from './lib/prelims-pdf-projection.ts';`,
      resolveDir:resolve('.'),
    },
    platform:'node',format:'cjs',bundle:true,outfile:bundle,
  });
  process.env.UPSC_PDF_GS_PREVIEW = '1';
  data = (await import(pathToFileURL(bundle).href)).default;
} finally {
  try { await unlink(bundle); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await rmdir(directory);
}

const {getPreparationInventory,getLegacyPreparationInventory,getQuestionPaths,questionReview,questionEligible,PDF_GS_VIEW,historicalPyqQuestions} = data;
const questions = new Map(historicalPyqQuestions.map(question=>[question.id,question]));
const pending = [];
const originalPaper = [];
const knownExceptions = new Map(decisions.records.filter(row=>!row.placements.length).map(row=>[row.questionId,row]));
const papers = new Map();
const byExam = {};
const nativeCohort = new Set();
const nativeIds = (inventory,exam)=>{
  const subjects = new Set(inventory.preparationViews.find(view=>view.id===PDF_GS_VIEW[exam]).subjectIds);
  return inventory.nodes.filter(node=>subjects.has(node.subjectId) && node.questionIdsByExam?.[exam].length);
};
for (const exam of Object.keys(PDF_GS_VIEW)) {
  const previous = nativeIds(getLegacyPreparationInventory(exam),exam);
  const preview = nativeIds(getPreparationInventory(exam),exam);
  const baseline = new Set(previous.flatMap(leaf=>leaf.questionIdsByExam[exam]));
  const memberships = new Map();
  const headings = new Map();
  for (const leaf of preview) {
    const heading = leaf.subjectId.split(':').at(-1);
    const members = headings.get(heading) ?? new Set();
    for (const id of leaf.questionIdsByExam[exam]) {
      if (!baseline.has(id)) throw Error('Preview admitted a new source record: '+id);
      members.add(id);
      const ids = memberships.get(id) ?? [];
      ids.push(leaf.id);
      memberships.set(id,ids);
    }
    headings.set(heading,members);
  }
  const mapped = new Set([...headings].filter(([heading])=>heading!=='exam-specific').flatMap(([,members])=>[...members]));
  const extra = new Set([...(headings.get('exam-specific') ?? [])].filter(id=>!mapped.has(id)));
  let paperOnly = 0;
  for (const id of baseline) {
    nativeCohort.add(id);
    const question = questions.get(id);
    if (!questionEligible(id) || !question || question.exam!==exam) throw Error('Unexpected source record: '+id);
    const paper = [exam,question.year,question.paper].join(' ');
    const record = papers.get(paper) ?? {paper,eligible:0,pdfMapped:0,examSpecific:0,paperOnly:0,pending:0,spotCheck:[]};
    record.eligible++;
    const projected = memberships.get(id) ?? [];
    if (mapped.has(id)) {
      record.pdfMapped++;
      if (projected.some(scope=>!scope.includes('/reviewed/'))) record.spotCheck.push(id);
    } else if (extra.has(id)) {
      record.examSpecific++;
    } else if (knownExceptions.has(id)) {
      record.paperOnly++;
      paperOnly++;
      originalPaper.push({paper,questionId:id,questionNumber:question.questionNumber,rationale:knownExceptions.get(id).rationale});
    } else {
      record.pending++;
      pending.push({
        paper,questionId:id,questionNumber:question.questionNumber,
        answerStatus:questionReview(id)?.status ?? 'legacy',
        expectedSourceTextHash:question.sourceTextHash,
        previousScopes:previous.filter(leaf=>leaf.questionIdsByExam[exam].includes(id)).map(leaf=>leaf.id),
        status:'pending-topic-review',
      });
    }
    papers.set(paper,record);
  }
  byExam[exam] = {
    baseline:baseline.size,pdfMapped:mapped.size,examSpecific:extra.size,
    paperOnly,pending:baseline.size-mapped.size-extra.size-paperOnly,
    headings:Object.fromEntries([...headings].map(([heading,members])=>[heading,members.size])),
  };
}

const byPaper = [...papers.values()].sort((left,right)=>left.paper.localeCompare(right.paper,'en',{numeric:true}));
for (const paper of byPaper) {
  paper.spotCheck.sort((left,right)=>questions.get(left).sourceTextHash.localeCompare(questions.get(right).sourceTextHash));
  paper.spotCheck = paper.spotCheck.slice(0,Math.max(3,Math.ceil(paper.spotCheck.length*0.1)));
}
pending.sort((left,right)=>left.paper.localeCompare(right.paper,'en',{numeric:true}) || left.questionNumber-right.questionNumber);

const individuallyDecided = new Set(decisions.records.map(row=>row.questionId));
const rulesById = new Map(rechecks.records.map(rule=>[rule.ruleId,{...rule,questionIds:[]}]));
for (const id of nativeCohort) {
  if (individuallyDecided.has(id)) continue;
  const matched = new Set();
  for (const path of getQuestionPaths(questions.get(id))) {
    let rule = path.taxonomyId ?? '';
    while (rule.includes('/') && !Object.hasOwn(crosswalk,rule)) rule = rule.slice(0,rule.lastIndexOf('/'));
    if (rulesById.has(rule)) matched.add(rule);
  }
  for (const rule of matched) rulesById.get(rule).questionIds.push(id);
}
for (const row of pilot.records) {
  if (questions.get(row.questionId)?.sourceTextHash!==row.expectedSourceTextHash) {
    throw Error('Pilot source changed: '+row.questionId);
  }
}
const ruleRechecks = [...rulesById.values()].flatMap(rule=>{
  const reviewedQuestions = new Set(rule.destination===crosswalk[rule.ruleId] ? rule.reviewedQuestionIds : []);
  const questionIds = rule.questionIds.filter(id=>!reviewedQuestions.has(id)).sort();
  return questionIds.length ? [{...rule,questionIds}] : [];
});
const report = {
  status:'preview',
  byExam,byPaper,pending,originalPaper,ruleRechecks,
  pilotCount:pilot.records.length,
  unresolvedRuleQuestions:new Set(ruleRechecks.flatMap(rule=>rule.questionIds)).size,
  spotChecksNeeded:byPaper.reduce((total,paper)=>total+paper.spotCheck.length,0),
};
console.log(JSON.stringify(process.argv.includes('--details') ? report : {
  status:report.status,byExam,pilotCount:report.pilotCount,spotChecksNeeded:report.spotChecksNeeded,
  unresolvedRules:ruleRechecks.length,unresolvedRuleQuestions:report.unresolvedRuleQuestions,
},null,2));
