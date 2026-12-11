"use client";

import {Fragment,useMemo,useState,type CSSProperties} from 'react';
import Link from 'next/link';
import type {PreparationExam,PreparationView} from '../../lib/preparation-exams';
import type {TrendQuestion} from '../../lib/trends-catalog';
import type {PaperCoverage} from '../../lib/paper-practice-catalog';
import {CSE_CSAT_PAPER} from '../../lib/cse-paper';
import {NDA_COMBINED_SESSION} from '../../lib/pyq-exams';
import {useHydrated} from '../../lib/use-hydrated';
import {PreparationSelector} from './preparation-selector';
import {NdaMathematicsTrends} from './nda-mathematics-trends';
import {TrendsRankChart} from './trends-rank-chart';

export type TrendExam = PreparationExam | 'CAPF';
const viewsByExam:Record<TrendExam,PreparationView[]>={
 CAPF:[{id:'capf-paper-i',paper:'Paper I',label:'Paper I',subjectIds:[]}],
 NDA:[
  {id:'nda-english',paper:'GAT',label:'English',subjectIds:[]},
  {id:'nda-science',paper:'GAT',label:'Science',subjectIds:[]},
  {id:'nda-gs',paper:'GAT',label:'GS',subjectIds:[]},
  {id:'nda-maths',paper:'Mathematics',label:'Mathematics',subjectIds:[]},
 ],
 CDS:[
  {id:'cds-gk',paper:'General Knowledge',label:'General Knowledge',subjectIds:[]},
  {id:'cds-english',paper:'English',label:'English',subjectIds:[]},
  {id:'cds-maths',paper:'Elementary Mathematics',label:'Elementary Mathematics',subjectIds:[]},
 ],
 CSE:[
  {id:'cse-gs',paper:'GS Paper I',label:'GS Paper I',subjectIds:[]},
  {id:'cse-csat',paper:'GS Paper II / CSAT',label:'GS Paper II / CSAT',subjectIds:[]},
 ],
};
const ranges=[5,10,0] as const;
const format=(value:number)=>new Intl.NumberFormat('en-IN').format(value);
type TrendRow={component:string;subcomponent:string;subject:string;topic:string;subtopic:string;taxonomyId?:string|null;studyPath?:string;componentStudyPath?:string;cells:Record<string,number>;total:number;recent:number};
type TrendColumn={year:number;term:string;key:string};

export function TrendsWorkspace({questions,initialExam,initialViewId,coverage}:{questions:TrendQuestion[];initialExam:TrendExam;initialViewId?:string;coverage:Record<string,Record<number,PaperCoverage>>}){
 const [exam,setExam]=useState<TrendExam>(initialExam);
 const [activeView,setActiveView]=useState<PreparationView>(viewsByExam[initialExam].find(view=>view.id===initialViewId)??viewsByExam[initialExam][0]);
 const [range,setRange]=useState<(typeof ranges)[number]>(10);
 const [mathBreakdown,setMathBreakdown]=useState<'year'|'paper'>('year');
 const [expandedComponent,setExpandedComponent]=useState<string|null>(null);
 const ready=useHydrated();
 const sectioned=exam==='NDA'&&activeView.paper==='GAT';
 const available=useMemo(()=>questions.filter(q=>q.exam===exam&&q.paper===activeView.paper&&(!sectioned||q.branch===activeView.label)),[questions,exam,activeView,sectioned]);
 const components=useMemo(()=>[...new Set(available.map(q=>q.component))].sort((a,b)=>a.localeCompare(b)),[available]);
 const years=useMemo(()=>[...new Set(available.map(q=>q.year))].sort((a,b)=>b-a).slice(0,range||undefined),[available,range]);
 const terms=useMemo(()=>exam==='NDA'||exam==='CDS'?['I','II']:['—'],[exam]);
 const ndaMathematics=exam==='NDA'&&activeView.id==='nda-maths';
 const combinedCoverage=ndaMathematics ? coverage[`NDA:${NDA_COMBINED_SESSION}:Mathematics`] : undefined;
 const paperGroups=years.map(year=>({year,terms:combinedCoverage?.[year]?[NDA_COMBINED_SESSION]:terms}));
 const annualMaths=ndaMathematics&&mathBreakdown==='year';
 const yearGroups=annualMaths?years.map(year=>({year,terms:['annual']})):paperGroups;
 const columns:TrendColumn[]=yearGroups.flatMap(({year,terms:yearTerms})=>yearTerms.map(term=>({year,term,key:`${year}:${term}`})));
 const rows=useMemo(()=>{
  const allowed=new Set(years),map=new Map<string,TrendRow>();
  for(const q of available){
   if(!allowed.has(q.year))continue;
   const key=`${q.component}\u0000${q.subcomponent}\u0000${q.subject}\u0000${q.topic}\u0000${q.subtopic}`;
   const row=map.get(key)||{component:q.component,subcomponent:q.subcomponent,subject:q.subject,topic:q.topic,subtopic:q.subtopic,taxonomyId:q.taxonomyId,studyPath:q.studyPath,componentStudyPath:q.componentStudyPath,cells:{},total:0,recent:0};
   const cell=`${q.year}:${q.term}`;row.cells[cell]=(row.cells[cell]||0)+q.count;row.total+=q.count;
   if(q.year>=Math.max(...years)-4)row.recent+=q.count;
   map.set(key,row);
  }
  return [...map.values()].sort((a,b)=>a.subject.localeCompare(b.subject)||a.topic.localeCompare(b.topic)||a.subtopic.localeCompare(b.subtopic));
 },[available,years]);
 const componentRows=useMemo(()=>{
  const map=new Map<string,TrendRow>();
  for(const row of rows){
   const component=map.get(row.component)||{component:row.component,subcomponent:'',subject:row.subject,topic:'',subtopic:'',componentStudyPath:row.componentStudyPath,cells:{},total:0,recent:0};
   for(const [cell,count] of Object.entries(row.cells))component.cells[cell]=(component.cells[cell]||0)+count;
   component.total+=row.total;component.recent+=row.recent;map.set(row.component,component);
  }
  return [...map.values()].sort((a,b)=>b.total-a.total||a.component.localeCompare(b.component));
 },[rows]);
 const subcomponentRows=useMemo(()=>{
  const groups=new Map<string,Map<string,TrendRow>>();
  for(const row of rows){
   const group=groups.get(row.component)||new Map<string,TrendRow>();
   const child=group.get(row.subcomponent)||{component:row.component,subcomponent:row.subcomponent,subject:row.subject,topic:'',subtopic:'',studyPath:row.studyPath,cells:{},total:0,recent:0};
   for(const [cell,count] of Object.entries(row.cells))child.cells[cell]=(child.cells[cell]||0)+count;
   child.total+=row.total;child.recent+=row.recent;group.set(row.subcomponent,child);groups.set(row.component,group);
  }
  return new Map([...groups].map(([component,group])=>[component,[...group.values()].sort((a,b)=>b.total-a.total||a.subcomponent.localeCompare(b.subcomponent))]));
 },[rows]);
 const selectedTotal=componentRows.reduce((sum,row)=>sum+row.total,0);
 const mathTermsByYear=new Map(paperGroups.map(group=>[group.year,group.terms]));
 function annualCount(cells:Record<string,number>,year:number) {
  return (mathTermsByYear.get(year)??[]).reduce((sum,term)=>sum+(cells[`${year}:${term}`]??0),0);
 }
 const annualCoverage=ndaMathematics ? [...paperGroups].reverse().map(({year})=>({
  year, combined:Boolean(combinedCoverage?.[year]),
  scored:componentRows.reduce((sum,row)=>sum+annualCount(row.cells,year),0),
 })) : [];
 const scoredByYear=new Map(annualCoverage.map(({year,scored})=>[year,scored]));
 const paperCount=ndaMathematics?paperGroups.reduce((sum,{year,terms:yearTerms})=>
  sum+yearTerms.filter(term=>coverage[`NDA:${term}:Mathematics`]?.[year]).length,0):0;
 const cellCount=(row:TrendRow,{year,term,key}:TrendColumn)=>
  term==='annual'?annualCount(row.cells,year):row.cells[key]??0;
 const maxCell=Math.max(1,...componentRows.flatMap(row=>columns.map(column=>cellCount(row,column))));
 const currentCoverage=exam==='CSE'?coverage[activeView.paper===CSE_CSAT_PAPER?'CSE:csat':'CSE:paper']:exam==='CAPF'?coverage['CAPF:paper']:undefined;
 function coverageLabel(year:number, term:string) {
  if (term==='annual') return <span className="nda-trends-scored">{scoredByYear.get(year)??0} scored
   {combinedCoverage?.[year] && <span className="nda-trends-combined">Combined</span>}
  </span>;
  const cell = ndaMathematics ? coverage['NDA:'+term+':Mathematics']?.[year] : currentCoverage?.[year];
  if (!cell) return term === '—' ? 'Questions' : term;
  const count = cell.available + ' / ' + cell.printed;
  return ndaMathematics && cell.detailsPath ? <Link href={cell.detailsPath}>{term} · {count}</Link> : count;
 }
 function countCell(row:TrendRow,column:TrendColumn,minHeat:number) {
  const count=cellCount(row,column);
  const mathCoverage=column.term==='annual'?scoredByYear.get(column.year):coverage[`NDA:${column.term}:Mathematics`]?.[column.year]?.available;
  return <td key={column.key} className={count?'has-count':''}
   style={count?{'--heat':Math.max(minHeat,count/maxCell)} as CSSProperties:undefined}>
   {count||(ndaMathematics&&mathCoverage?0:'—')}
  </td>;
 }
 function chooseExam(next:TrendExam){setExpandedComponent(null);setExam(next);setActiveView(viewsByExam[next][0]);}
 function chooseView(next:PreparationView){setExpandedComponent(null);setActiveView(next);}
 return <main className="trends-page">
  <h1>Question trends</h1>
  <div className="trends-toolbar">
   <PreparationSelector onCapf={() => chooseExam('CAPF')} exam={exam} views={viewsByExam[exam]} activeView={activeView} disabled={!ready} onExam={chooseExam} onView={chooseView}/>
   <div className="trends-range" role="group" aria-label="Years">{ranges.map(value=><button type="button" key={value} aria-pressed={range===value} onClick={()=>setRange(value)}>{value?`Last ${value}`:'All years'}</button>)}</div>
  </div>
  <div className="trends-context"><h2>{exam} · {activeView.paper}{sectioned?` · ${activeView.label}`:''}</h2><span>{componentRows.length?`${format(selectedTotal)} ${ndaMathematics?`scored questions · ${paperCount} papers`:'questions'} · ${Math.min(...years)}–${Math.max(...years)}`:'No mapped questions'}</span></div>
  {componentRows.length > 0 && (ndaMathematics
   ? <NdaMathematicsTrends chapters={componentRows} annualCoverage={annualCoverage} total={selectedTotal}
      ready={ready} annualCount={annualCount}/>
   : <TrendsRankChart key={activeView.id} rows={componentRows} years={years} terms={terms} components={components}
      abbreviate={activeView.id==='cse-gs'} ready={ready}/>)}
  <section className="trends-table-section">
   {!componentRows.length?<div className="trends-empty">No official {exam} {activeView.label} questions have been imported yet.</div>:<>
    {ndaMathematics ? <div className="nda-trends-table-header">
     <h2>Chapter and subtopic counts</h2>
     <div className="trends-range" role="group" aria-label="Count breakdown">
      <button type="button" aria-pressed={annualMaths} disabled={!ready} onClick={()=>setMathBreakdown('year')}>By year</button>
      <button type="button" aria-pressed={!annualMaths} disabled={!ready} onClick={()=>setMathBreakdown('paper')}>By paper</button>
     </div>
    </div> : <h2>Question counts by year</h2>}
    <div className="trends-table-scroll" role="region" aria-label="Detailed question counts" tabIndex={0}><table
     className={ndaMathematics?'trends-table nda-trends-table':'trends-table'} data-breakdown={ndaMathematics?mathBreakdown:undefined}>
    <thead><tr><th rowSpan={2}>{ndaMathematics?'Rank & chapter':'Rank & component'}</th>{yearGroups.map(({year,terms:yearTerms})=><th key={year} colSpan={yearTerms.length}>{currentCoverage?.[year]?.detailsPath?<Link href={currentCoverage[year].detailsPath!}>{year}</Link>:year}</th>)}<th rowSpan={2}>Total</th><th rowSpan={2}>Share</th></tr><tr>{columns.map(({year,term,key})=><th key={key}>{coverageLabel(year,term)}</th>)}</tr></thead>
    <tbody>{componentRows.map((row,index)=>{
     const share=selectedTotal?row.total/selectedTotal*100:0,isExpanded=expandedComponent===row.component,children=subcomponentRows.get(row.component)||[];
     return <Fragment key={row.component}>
      <tr className="trend-component-row"><th scope="row"><button type="button" className="trend-component-toggle" disabled={!ready} aria-expanded={isExpanded} onClick={()=>setExpandedComponent(current=>current===row.component?null:row.component)}><span className="trend-rank">{index+1}</span><strong>{row.component}</strong><span className="trend-chevron" aria-hidden="true">⌄</span></button><div className="trend-share-bar" aria-hidden="true"><i style={{width:`${share}%`}} /></div></th>{columns.map(column=>countCell(row,column,.12))}<td className="trend-total"><strong>{row.total}</strong></td><td className="trend-share"><strong>{share.toFixed(1)}%</strong></td></tr>
      {isExpanded&&children.map(child=>{const childShare=selectedTotal?child.total/selectedTotal*100:0;return <tr className="trend-subcomponent-row" key={`${row.component}:${child.subcomponent}`}><th scope="row"><div className="trend-subcomponent-title"><span aria-hidden="true">↳</span><strong>{child.studyPath?<Link href={child.studyPath}>{child.subcomponent}</Link>:child.subcomponent}</strong></div></th>{columns.map(column=>countCell(child,column,.1))}<td className="trend-total"><strong>{child.total}</strong></td><td className="trend-share">{childShare.toFixed(1)}%</td></tr>})}
     </Fragment>;
    })}</tbody>
   </table></div></>}
  </section>
 </main>;
}
