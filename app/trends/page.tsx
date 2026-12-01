import type {Metadata} from 'next';
import {SiteHeader} from '../components/site-header';
import {TrendsWorkspace} from '../components/trends-workspace';
import {getTrendQuestions} from '../../lib/trends-catalog';
import {getPaperPracticeRows} from '../../lib/paper-practice-catalog';

export const metadata:Metadata={title:'PYQ Trends',description:'Explore UPSC PYQ topic and subtopic frequency by exam, paper, year and term.'};
export default async function TrendsPage({searchParams}:{searchParams:Promise<{exam?:string;view?:string}>}){
 const params=await searchParams;
 const initialExam=params.exam==='CSE'?'CSE':'NDA';
 const coverage=Object.fromEntries(getPaperPracticeRows().filter(row=>row.exam==='CSE').map(row=>[row.id,row.coverage??{}]));
 return <><SiteHeader/><TrendsWorkspace questions={getTrendQuestions()} initialExam={initialExam} initialViewId={params.view} coverage={coverage}/></>;
}
