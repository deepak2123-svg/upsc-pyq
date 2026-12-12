import {historicalPyqQuestions,type PyqQuestion} from './pyq-catalog';
import {cdsGkPilot} from './cds-gk-pilot-release';
import {questionEligible,questionReview} from './question-review';
import {NDA_COMBINED_SESSION} from './pyq-exams';
import type { NdaGatPaperSection } from './practice-types';
import nda2018IGat from '../content/nda-2018-i-official-paper.json' with {type:'json'};
import nda2018IIGat from '../content/nda-2018-ii-official-paper.json' with {type:'json'};
import cse2021Gs from '../content/cse-2021-gs-i-official-paper.json' with {type:'json'};
import cse2021Csat from '../content/cse-2021-csat-official-paper.json' with {type:'json'};
import cse2020Gs from '../content/cse-2020-gs-i-official-paper.json' with {type:'json'};
import cse2020Csat from '../content/cse-2020-csat-official-paper.json' with {type:'json'};
import cse2019Gs from '../content/cse-2019-gs-i-official-paper.json' with {type:'json'};
import cse2019Csat from '../content/cse-2019-csat-official-paper.json' with {type:'json'};
import cse2018Gs from '../content/cse-2018-gs-i-official-paper.json' with {type:'json'};
import cse2018Csat from '../content/cse-2018-csat-official-paper.json' with {type:'json'};
import cse2017Gs from '../content/cse-2017-gs-i-official-paper.json' with {type:'json'};
import cse2017Csat from '../content/cse-2017-csat-official-paper.json' with {type:'json'};
import cse2016Gs from '../content/cse-2016-gs-i-official-paper.json' with {type:'json'};
import cse2016Csat from '../content/cse-2016-csat-official-paper.json' with {type:'json'};
import cse2015Gs from '../content/cse-2015-gs-i-official-paper.json' with {type:'json'};
import cse2015Csat from '../content/cse-2015-csat-official-paper.json' with {type:'json'};
import cse2014Gs from '../content/cse-2014-gs-i-official-paper.json' with {type:'json'};
import cse2014Csat from '../content/cse-2014-csat-official-paper.json' with {type:'json'};
import cse2013Gs from '../content/cse-2013-gs-i-official-paper.json' with {type:'json'};
import cse2013Csat from '../content/cse-2013-csat-official-paper.json' with {type:'json'};
import cse2023Csat from '../content/cse-2023-csat-official-paper.json' with {type:'json'};
import cse2024Csat from '../content/cse-2024-csat-official-paper.json' with {type:'json'};
import cse2025Csat from '../content/cse-2025-csat-official-paper.json' with {type:'json'};
import cse2022Csat from '../content/cse-2022-csat-official-paper.json' with {type:'json'};
import cse2022Gs from '../content/cse-2022-gs-i-official-paper.json' with {type:'json'};
import cse2023Gs from '../content/cse-2023-gs-i-official-paper.json' with {type:'json'};
import cse2024Gs from '../content/cse-2024-gs-i-official-paper.json' with {type:'json'};
import cse2025Gs from '../content/cse-2025-gs-i-official-paper.json' with {type:'json'};
import cse2026Csat from '../content/cse-2026-csat-official-paper.json' with {type:'json'};
import cse2026Gs from '../content/cse-2026-gs-i-official-paper.json' with {type:'json'};
import nda2022IIMathematics from '../content/nda-2022-ii-mathematics-official-paper.json' with {type:'json'};
import nda2022IMathematics from '../content/nda-2022-i-mathematics-official-paper.json' with {type:'json'};
import nda2021IIMathematics from '../content/nda-2021-ii-mathematics-official-paper.json' with {type:'json'};
import nda2021IMathematics from '../content/nda-2021-i-mathematics-official-paper.json' with {type:'json'};
import nda2020IAndIIMathematics from '../content/nda-2020-i-ii-mathematics-official-paper.json' with {type:'json'};
import nda2019IIMathematics from '../content/nda-2019-ii-mathematics-official-paper.json' with {type:'json'};
import nda2019IMathematics from '../content/nda-2019-i-mathematics-official-paper.json' with {type:'json'};
import nda2018IIMathematics from '../content/nda-2018-ii-mathematics-official-paper.json' with {type:'json'};
import nda2018IMathematics from '../content/nda-2018-i-mathematics-official-paper.json' with {type:'json'};
import nda2017IIMathematics from '../content/nda-2017-ii-mathematics-official-paper.json' with {type:'json'};
import nda2017IMathematics from '../content/nda-2017-i-mathematics-official-paper.json' with {type:'json'};
import nda2016IIMathematics from '../content/nda-2016-ii-mathematics-official-paper.json' with {type:'json'};
import nda2016IMathematics from '../content/nda-2016-i-mathematics-official-paper.json' with {type:'json'};
import nda2015IIMathematics from '../content/nda-2015-ii-mathematics-official-paper.json' with {type:'json'};
import nda2015IMathematics from '../content/nda-2015-i-mathematics-official-paper.json' with {type:'json'};
import nda2014IIMathematics from '../content/nda-2014-ii-mathematics-official-paper.json' with {type:'json'};
import nda2014IMathematics from '../content/nda-2014-i-mathematics-official-paper.json' with {type:'json'};
import nda2023IMathematics from '../content/nda-2023-i-mathematics-official-paper.json' with {type:'json'};
import nda2023IIMathematics from '../content/nda-2023-ii-mathematics-official-paper.json' with {type:'json'};
import nda2024IMathematics from '../content/nda-2024-i-mathematics-official-paper.json' with {type:'json'};
import nda2024IIMathematics from '../content/nda-2024-ii-mathematics-official-paper.json' with {type:'json'};
import nda2025IMathematics from '../content/nda-2025-i-mathematics-official-paper.json' with {type:'json'};
import nda2025IIMathematics from '../content/nda-2025-ii-mathematics-official-paper.json' with {type:'json'};
import nda2026IMathematics from '../content/nda-2026-i-mathematics-official-paper.json' with {type:'json'};
import nda2026IIMathematics from '../content/nda-2026-ii-mathematics-official-paper.json' with {type:'json'};
import { reviewedCapfReleases } from './reviewed-capf-papers.ts';
import {CSE_CSAT_PAPER,CSE_GS_PAPER,isCseCsat,type CsePaperExclusionStatus,type PaperScoringExclusion} from './cse-paper';
export type PaperPracticeExam='CSE'|'CAPF'|'CDS'|'NDA';
export type PaperCoverage={printed:number;available:number;detailsPath?:string;scoringExclusion?:PaperScoringExclusion};
export type PaperPracticeRow={id:string;exam:PaperPracticeExam;label:string;color:string;counts:Record<number,number>;withdrawnByYear:Record<number,number[]>;coverage?:Record<number,PaperCoverage>};
const colors={CSE:'#2f67ed',CAPF:'#bd5500',CDS:'#087f78',NDA:'#7437ef'} as const;
const definitions=[['CSE:paper','CSE','CSE · '+CSE_GS_PAPER],['CSE:csat','CSE','CSE · '+CSE_CSAT_PAPER],['CAPF:paper','CAPF','CAPF · Paper I'],['CDS:I:English','CDS','CDS I · English'],['CDS:I:General Knowledge','CDS','CDS I · General Knowledge'],['CDS:I:Elementary Mathematics','CDS','CDS I · Elementary Mathematics'],['CDS:II:English','CDS','CDS II · English'],['CDS:II:General Knowledge','CDS','CDS II · General Knowledge'],['CDS:II:Elementary Mathematics','CDS','CDS II · Elementary Mathematics'],['NDA:I:Mathematics','NDA','NDA I · Mathematics'],['NDA:I:GAT','NDA','NDA I · GAT'],['NDA:II:Mathematics','NDA','NDA II · Mathematics'],['NDA:II:GAT','NDA','NDA II · GAT'],[`NDA:${NDA_COMBINED_SESSION}:Mathematics`,'NDA',`NDA ${NDA_COMBINED_SESSION} · Mathematics`]] as const;
const sectionedNdaGatPapers = [
  { cell: 'NDA:I:GAT', paper: nda2018IGat },
  { cell: 'NDA:II:GAT', paper: nda2018IIGat },
] as const;
const sectionedGatKeyBySlug = new Map<string, string>(sectionedNdaGatPapers.map(({ cell, paper }) => [paper.paperId, cell + ':2018']));
const sectionedGatKeys = new Set(sectionedGatKeyBySlug.values());
const ndaGatSlotById = new Map(sectionedNdaGatPapers.flatMap(({ cell, paper }) =>
  paper.questions.map(question => [question.id, { cell, scope: question.preparationScope }] as const)));

export function sectionedNdaGatPaperKey(slug: string) {
  return sectionedGatKeyBySlug.get(slug);
}

export function isSectionedNdaGatPaper(key: string) {
  return sectionedGatKeys.has(key);
}

export function ndaGatSourceSection(questionId: string): NdaGatPaperSection | undefined {
  const scope = ndaGatSlotById.get(questionId)?.scope;
  if (scope === 'english' || scope === 'science' || scope === 'gs') return scope;
  if (scope === 'defence-world-history') return 'gs';
}

function cdsSubject(question:PyqQuestion){if(question.sourcePaperName)return question.sourcePaperName;const value=`${question.subject} ${question.topic}`.toLowerCase();if(value.includes('english'))return 'English';if(value.includes('mathemat'))return 'Elementary Mathematics';return 'General Knowledge';}
function keyFor(question:PyqQuestion){
 if(question.exam==='CSE')return isCseCsat(question)?'CSE:csat':'CSE:paper';
 if(question.exam==='CAPF')return 'CAPF:paper';
 if(question.exam==='CDS')return `CDS:${/^(2|II)$/i.test(question.paper)?'II':'I'}:${cdsSubject(question)}`;
 const reviewedSlot=ndaGatSlotById.get(question.id);
 if(reviewedSlot)return reviewedSlot.cell;
 if(question.paper===NDA_COMBINED_SESSION+' Mathematics')return `NDA:${NDA_COMBINED_SESSION}:Mathematics`;
 const term=question.paper.startsWith('II')?'II':'I';
 const paper=/mathemat/i.test(`${question.paper} ${question.subject}`)?'Mathematics':'GAT';
 return `NDA:${term}:${paper}`;
}
const eligible=historicalPyqQuestions.filter(question=>questionEligible(question.id));
const byCell=new Map<string,PyqQuestion[]>();
for (const question of eligible) {
  const key = `${keyFor(question)}:${question.year}`;
  if (isSectionedNdaGatPaper(key) && !ndaGatSlotById.has(question.id)) continue;
  const list = byCell.get(key) ?? [];
  list.push(question);
  byCell.set(key, list);
}
const withdrawnByCell = new Map<string,Set<number>>();
for (const question of historicalPyqQuestions) {
  if (questionReview(question.id)?.status !== 'withdrawn') continue;
  const key = `${keyFor(question)}:${question.year}`;
  if (isSectionedNdaGatPaper(key) && !ndaGatSlotById.has(question.id)) continue;
  const numbers = withdrawnByCell.get(key) ?? new Set<number>();
  numbers.add(question.questionNumber);
  withdrawnByCell.set(key,numbers);
}
type ReviewedPaperRelease = {paperId:string;source:{year:number;examinationDate:string;originalPdfUrl:string};
  evidence:{status:string;series:string;url:string;asset:string;sha256:string;archived?:boolean;droppedQuestions:number[];scoringExclusion?:PaperScoringExclusion};questions:readonly {id:string;questionNumber:number}[]};
const reviewedCsePapers = new Map<string,{paper:'GS-I'|'GS-II';release:ReviewedPaperRelease}>([
  ['CSE:paper:2026', {paper:'GS-I', release:cse2026Gs}],
  ['CSE:csat:2026', {paper:'GS-II', release:cse2026Csat}],
  ['CSE:paper:2025', {paper:'GS-I', release:cse2025Gs}],
  ['CSE:csat:2025', {paper:'GS-II', release:cse2025Csat}],
  ['CSE:paper:2024', {paper:'GS-I', release:cse2024Gs}],
  ['CSE:csat:2024', {paper:'GS-II', release:cse2024Csat}],
  ['CSE:paper:2023', {paper:'GS-I', release:cse2023Gs}],
  ['CSE:csat:2023', {paper:'GS-II', release:cse2023Csat}],
  ['CSE:paper:2022', {paper:'GS-I', release:cse2022Gs}],
  ['CSE:csat:2022', {paper:'GS-II', release:cse2022Csat}],
  ['CSE:csat:2013', {paper:'GS-II', release:cse2013Csat}],
  ['CSE:paper:2013', {paper:'GS-I', release:cse2013Gs}],
  ['CSE:csat:2014', {paper:'GS-II', release:cse2014Csat}],
  ['CSE:paper:2014', {paper:'GS-I', release:cse2014Gs}],
  ['CSE:csat:2015', {paper:'GS-II', release:cse2015Csat}],
  ['CSE:paper:2015', {paper:'GS-I', release:cse2015Gs}],
  ['CSE:csat:2016', {paper:'GS-II', release:cse2016Csat}],
  ['CSE:paper:2016', {paper:'GS-I', release:cse2016Gs}],
  ['CSE:csat:2017', {paper:'GS-II', release:cse2017Csat}],
  ['CSE:paper:2017', {paper:'GS-I', release:cse2017Gs}],
  ['CSE:csat:2018', {paper:'GS-II', release:cse2018Csat}],
  ['CSE:paper:2018', {paper:'GS-I', release:cse2018Gs}],
  ['CSE:csat:2019', {paper:'GS-II', release:cse2019Csat}],
  ['CSE:paper:2019', {paper:'GS-I', release:cse2019Gs}],
  ['CSE:csat:2020', {paper:'GS-II', release:cse2020Csat}],
  ['CSE:paper:2020', {paper:'GS-I', release:cse2020Gs}],
  ['CSE:csat:2021', {paper:'GS-II', release:cse2021Csat}],
  ['CSE:paper:2021', {paper:'GS-I', release:cse2021Gs}],
]);
const reviewedCseQuestionIds = new Set([...reviewedCsePapers.values()].flatMap(({release}) => release.questions.map(question => question.id)));
export function isReviewedCsePaperQuestion(id:string) { return reviewedCseQuestionIds.has(id); }

const reviewedCapfPapers = new Map<string, ReviewedPaperRelease>(
  reviewedCapfReleases.map(paper => [`CAPF:paper:${paper.source.year}`, paper]),
);
const reviewedCapfQuestionIds = new Set([...reviewedCapfPapers.values()].flatMap(paper => paper.questions.map(question => question.id)));
export function isReviewedCapfPaperQuestion(id: string) { return reviewedCapfQuestionIds.has(id); }
export function reviewedCapfPaperBySlug(slug: string) {
  for (const [paperKey, release] of reviewedCapfPapers) {
    if (release.paperId === slug) return { paperKey, release };
  }
}

type ReviewedNdaMathematicsRelease = ReviewedPaperRelease & {
  source: {session:string;timeMinutes:number};
  evidence: {scored:number;listingUrl:string;releasedAt:string;releaseDateBasis?:string};
};
const reviewedNdaMathematicsPapers = new Map<string, ReviewedNdaMathematicsRelease>([
  ['NDA:II:Mathematics:2022', nda2022IIMathematics],
  ['NDA:I:Mathematics:2022', nda2022IMathematics],
  ['NDA:II:Mathematics:2021', nda2021IIMathematics],
  ['NDA:I:Mathematics:2021', nda2021IMathematics],
  ['NDA:I & II:Mathematics:2020', nda2020IAndIIMathematics],
  ['NDA:II:Mathematics:2019', nda2019IIMathematics],
  ['NDA:I:Mathematics:2019', nda2019IMathematics],
  ['NDA:II:Mathematics:2018', nda2018IIMathematics],
  ['NDA:I:Mathematics:2018', nda2018IMathematics],
  ['NDA:II:Mathematics:2017', nda2017IIMathematics],
  ['NDA:I:Mathematics:2017', nda2017IMathematics],
  ['NDA:II:Mathematics:2016', nda2016IIMathematics],
  ['NDA:I:Mathematics:2016', nda2016IMathematics],
  ['NDA:II:Mathematics:2015', nda2015IIMathematics],
  ['NDA:I:Mathematics:2015', nda2015IMathematics],
  ['NDA:II:Mathematics:2014', nda2014IIMathematics],
  ['NDA:I:Mathematics:2014', nda2014IMathematics],
  ['NDA:I:Mathematics:2023', nda2023IMathematics],
  ['NDA:I:Mathematics:2024', nda2024IMathematics],
]);
const ndaMathematicsCoveragePapers = new Map<string, Pick<ReviewedPaperRelease, 'paperId' | 'questions'>>([
  ...reviewedNdaMathematicsPapers,
  ['NDA:II:Mathematics:2023', nda2023IIMathematics],
  ['NDA:II:Mathematics:2024', nda2024IIMathematics],
  ['NDA:I:Mathematics:2025', nda2025IMathematics],
  ['NDA:II:Mathematics:2025', nda2025IIMathematics],
  ['NDA:I:Mathematics:2026', nda2026IMathematics],
  ['NDA:II:Mathematics:2026', nda2026IIMathematics],
]);
export function reviewedNdaMathematicsPaperSlugs() {
  return [...reviewedNdaMathematicsPapers.values()].map(release => release.paperId);
}
export function reviewedNdaMathematicsPaperBySlug(slug:string) {
  for (const [paperKey, release] of reviewedNdaMathematicsPapers) {
    if (release.paperId === slug) return { paperKey, release };
  }
}
const reviewedNdaMathematicsQuestionIds = new Set([...reviewedNdaMathematicsPapers.values()].flatMap(paper => paper.questions.map(question => question.id)));
export function isReviewedNdaMathematicsQuestion(id: string) { return reviewedNdaMathematicsQuestionIds.has(id); }

const paperExclusions = new Map<string, CsePaperExclusionStatus>();
const reviewedReleases = [...reviewedCsePapers.values()].map(({ release }) => release).concat([...reviewedCapfPapers.values()], [...reviewedNdaMathematicsPapers.values()]);
for (const release of reviewedReleases) {
  const { droppedQuestions, scoringExclusion } = release.evidence;
  for (const { id, questionNumber } of release.questions) {
    if (questionReview(id)?.status !== 'withdrawn') continue;
    if (droppedQuestions.includes(questionNumber)) paperExclusions.set(id, 'dropped');
    if (scoringExclusion?.questionNumbers.includes(questionNumber)) paperExclusions.set(id, 'excluded-by-rule');
  }
}
export function paperExclusionStatus(id: string) { return paperExclusions.get(id); }

const unscoredByCell = new Map<string, PyqQuestion[]>();
for (const question of historicalPyqQuestions) {
  if (!paperExclusions.has(question.id)) continue;
  const key = `${keyFor(question)}:${question.year}`;
  const questions = unscoredByCell.get(key) ?? [];
  questions.push(question);
  unscoredByCell.set(key, questions);
}

export function reviewedCsePaperSlugs() {
  return [...reviewedCsePapers.values()].filter(paper => paper.release.source.year<2026).map(paper=>paper.release.paperId);
}
export function reviewedCsePaperBySlug(slug:string) {
  for(const [paperKey,paper] of reviewedCsePapers) if(paper.release.paperId===slug)return {...paper,paperKey};
  return undefined;
}
export function getPaperPracticeRows(): PaperPracticeRow[] {
  const years = getPaperPracticeYears();
  return definitions.map(([id,exam,label]) => {
    const counts = Object.fromEntries(years.map(year => {
      const key = `${id}:${year}`;
      return [year, (byCell.get(key)?.length ?? 0) + (unscoredByCell.get(key)?.length ?? 0)];
    }));
    const withdrawnByYear = Object.fromEntries(years.flatMap(year => {
      const key = `${id}:${year}`;
      const registered = (reviewedCsePapers.get(key)?.release ?? reviewedCapfPapers.get(key) ?? reviewedNdaMathematicsPapers.get(key))?.evidence.droppedQuestions;
      const numbers = registered ?? [...(withdrawnByCell.get(key) ?? [])].sort((a,b) => a-b);
      return numbers.length ? [[year,numbers] as const] : [];
    }));
    const row: PaperPracticeRow = { id, exam, label, color: colors[exam], counts, withdrawnByYear };
    if (cdsGkPilot && cdsGkPilot.paperKey === `${id}:${cdsGkPilot.release.source.year}`) {
      const { paperId, source } = cdsGkPilot.release;
      row.coverage = {
        [source.year]: { printed: source.expectedSlots, available: counts[source.year], detailsPath: '/papers/' + paperId },
      };
    }
    if (exam === 'CSE' || exam === 'CAPF') row.coverage = Object.fromEntries(years.map(year => {
      const key = `${id}:${year}`;
      const reviewed = reviewedCsePapers.get(key)?.release ?? reviewedCapfPapers.get(key);
      const printed = reviewed?.questions.length ?? (exam === 'CAPF' ? 125 : id === 'CSE:csat' ? 80 : 100);
      return [year, {
        printed, available: byCell.get(`${id}:${year}`)?.length ?? 0,
        ...(reviewed ? { detailsPath: '/papers/'+reviewed.paperId } : {}),
        ...(reviewed?.evidence.scoringExclusion && {scoringExclusion:reviewed.evidence.scoringExclusion}),
      }];
    }));
    if (exam === 'NDA' && id.endsWith(':Mathematics')) {
      row.coverage = Object.fromEntries(years.flatMap(year => {
        const key = id + ':' + year;
        const release = ndaMathematicsCoveragePapers.get(key);
        if (!release) return [];
        return [[year, {printed:release.questions.length, available:byCell.get(key)?.length ?? 0, detailsPath:'/papers/'+release.paperId}]];
      }));
    }
    return row;
  });
}
export function getPaperPracticeYears(){return [...new Set(eligible.map(question=>question.year))].sort((a,b)=>a-b);}
export function isPaperPracticeKey(key:string){return byCell.has(key)||unscoredByCell.has(key);}
export function resolvePaperKeys(keys:string[], paperSection?: NdaGatPaperSection){
  const questions = [...new Set(keys)].flatMap(key => {
    const rows = [...(byCell.get(key) ?? []), ...(unscoredByCell.get(key) ?? [])];
    return isSectionedNdaGatPaper(key) && paperSection
      ? rows.filter(question => ndaGatSourceSection(question.id) === paperSection)
      : rows;
  });
  return [...new Map(questions.map(question => [question.id, question])).values()];
}
