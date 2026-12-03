import type {Metadata} from 'next';
import {SiteHeader} from '../components/site-header';
import {TrendsWorkspace} from '../components/trends-workspace';
import {getTrendQuestions} from '../../lib/trends-catalog';
import {getPaperPracticeRows} from '../../lib/paper-practice-catalog';
import {isPreparationExam} from '../../lib/preparation-exams';

export const metadata:Metadata={title:'PYQ Trends',description:'Explore UPSC PYQ topic and subtopic frequency by exam, paper, year and term.'};
export default async function TrendsPage({searchParams}:{searchParams:Promise<{exam?:string|string[];view?:string|string[]}>}){
 const params=await searchParams;
 const requestedExam=(Array.isArray(params.exam)?params.exam[0]:params.exam)?.toUpperCase();
 const initialExam=requestedExam === 'CAPF' || isPreparationExam(requestedExam) ? requestedExam : 'CSE';
 const initialViewId=Array.isArray(params.view)?params.view[0]:params.view;
 const coverage=Object.fromEntries(getPaperPracticeRows().filter(row=>row.coverage).map(row=>[row.id,row.coverage??{}]));
 return <><SiteHeader/><TrendsWorkspace questions={getTrendQuestions()} initialExam={initialExam} initialViewId={initialViewId} coverage={coverage}/></>;
}
