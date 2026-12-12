import Link from 'next/link';
import cds2025IGkDraft from '../../../content/staging/cds-2025-i-gk-import-draft.json';
import {cdsGkPilot} from '../../../lib/cds-gk-pilot-release';
import {notFound} from 'next/navigation';
import {SiteHeader} from '../../components/site-header';
import {OfficialPaperLauncher} from '../../components/official-paper-launcher';
import nda2019I from '../../../content/nda-2019-i-official-paper.json';
import nda2019II from '../../../content/nda-2019-ii-official-paper.json';
import nda2018II from '../../../content/nda-2018-ii-official-paper.json';
import nda2018I from '../../../content/nda-2018-i-official-paper.json';
import nda2017II from '../../../content/nda-2017-ii-official-paper.json';
import nda2017I from '../../../content/nda-2017-i-official-paper.json';
import nda2016I from '../../../content/nda-2016-i-official-paper.json';
import nda2016II from '../../../content/nda-2016-ii-official-paper.json';
import nda2015II from '../../../content/nda-2015-ii-official-paper.json';
import nda2015I from '../../../content/nda-2015-i-official-paper.json';
import nda2014I from '../../../content/nda-2014-i-official-paper.json';
import nda2014II from '../../../content/nda-2014-ii-official-paper.json';
import nda2020 from '../../../content/nda-2020-i-ii-official-paper.json';
import nda2021I from '../../../content/nda-2021-i-official-paper.json';
import nda2021II from '../../../content/nda-2021-ii-official-paper.json';
import nda2022I from '../../../content/nda-2022-i-official-paper.json';
import nda2022II from '../../../content/nda-2022-ii-official-paper.json';
import nda2023I from '../../../content/nda-2023-i-official-paper.json';
import nda2023II from '../../../content/nda-2023-ii-official-paper.json';
import nda2024I from '../../../content/nda-2024-i-official-paper.json';
import nda2024II from '../../../content/nda-2024-ii-reviewed-paper.json';
import nda2026IIMathematics from '../../../content/nda-2026-ii-mathematics-official-paper.json';
import nda2026IMathematics from '../../../content/nda-2026-i-mathematics-official-paper.json';
import nda2025IMathematics from '../../../content/nda-2025-i-mathematics-official-paper.json';
import nda2025IIMathematics from '../../../content/nda-2025-ii-mathematics-official-paper.json';
import nda2024IIMathematics from '../../../content/nda-2024-ii-mathematics-official-paper.json';
import nda2023IIMathematics from '../../../content/nda-2023-ii-mathematics-official-paper.json';
import {getPreparationInventory} from '../../../lib/preparation-catalog';
import {questionEligible} from '../../../lib/question-review';
import type {PracticeRecipeV4,PracticeRecipeV5} from '../../../lib/practice-types';
import {reviewedCapfPaperBySlug,reviewedCsePaperBySlug,reviewedCsePaperSlugs,reviewedNdaMathematicsPaperBySlug,reviewedNdaMathematicsPaperSlugs,resolvePaperKeys,sectionedNdaGatPaperKey} from '../../../lib/paper-practice-catalog';
import {csePaperName,paperScoringExclusionNotice} from '../../../lib/cse-paper';

type PaperQuestion={id:string;questionNumber:number;preparationScope:string;source?:{ originalPdfUrl?:string }};
type PaperData={paperId:string;questions:PaperQuestion[];evidence?:{status:string;series?:string;url?:string;asset?:string|null;sha256?:string|null;issuerArchiveUrl?:string}};
const papers:Record<string,{data:PaperData;title:string;summary:string;notice:string}>={
 'cds-2025-i-gk': {data: cds2025IGkDraft, title: 'CDS I 2025 · General Knowledge', summary: '120 available / 120 source questions · Series A', notice: 'All 120 questions are scored against the official final Series A key.'},
 'nda-2023-ii-mathematics':{data:nda2023IIMathematics,title:'NDA II 2023 · Mathematics',summary:'120 available / 120 source questions · Paper I · Series A',notice:'All 120 questions are scored against the official final Series A Mathematics key.'},
 'nda-2024-ii-mathematics':{data:nda2024IIMathematics,title:'NDA II 2024 · Mathematics',summary:'120 available / 120 source questions · Paper I · Series A',notice:'No matching official UPSC Mathematics key was located. All 120 answers were independently reviewed; Q26, Q79, Q94 and Q100 are scored under explicit intended-reading notes for defects in the printed items.'},
 'nda-2025-ii-mathematics':{data:nda2025IIMathematics,title:'NDA II 2025 · Mathematics',summary:'120 available / 120 source questions · Paper I · Series A',notice:'All 120 questions use the supplied publisher Set A key with 15 independently reasoned corrections; no official UPSC key was supplied.'},
 'nda-2025-i-mathematics':{data:nda2025IMathematics,title:'NDA I 2025 · Mathematics',summary:'120 available / 120 source questions · Paper I · Series A',notice:'All 120 questions are scored against the official final Series A Mathematics key.'},
 'nda-2026-i-mathematics':{data:nda2026IMathematics,title:'NDA I 2026 · Mathematics',summary:'120 available / 120 source questions · Paper I · Series A',notice:'All 120 questions are scored against the official provisional Series A Mathematics key.'},
 'nda-2026-ii-mathematics':{data:nda2026IIMathematics,title:'NDA II 2026 · Mathematics',summary:'120 available / 120 source questions · Paper I · Series A',notice:'All 120 questions are scored against the official provisional Series A Mathematics key.'},
 'nda-2018-ii-gat':{data:nda2018II,title:'NDA II 2018 · GAT',summary:'150 available / 150 source questions · English 50 · Science 44 · GS 56',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2018-i-gat':{data:nda2018I,title:'NDA I 2018 · GAT',summary:'150 available / 150 source questions · English 50 · Science 44 · GS 56',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2017-ii-gat':{data:nda2017II,title:'NDA II 2017 · GAT',summary:'150 available / 150 source questions · English 50 · Science 51 · GS 49',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2017-i-gat':{data:nda2017I,title:'NDA I 2017 · GAT',summary:'150 available / 150 source questions · English 50 · Science 48 · GS 52',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2016-i-gat':{data:nda2016I,title:'NDA I 2016 · GAT',summary:'150 available / 150 source questions · English 50 · Science 49 · GS 51',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2016-ii-gat':{data:nda2016II,title:'NDA II 2016 · GAT',summary:'150 available / 150 source questions · English 50 · Science 50 · GS 50',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2015-ii-gat':{data:nda2015II,title:'NDA II 2015 · GAT',summary:'150 available / 150 source questions · English 50 · Science 50 · GS 50',notice:'All 150 questions are scored against the official final Series A key.'},
 'nda-2015-i-gat':{data:nda2015I,title:'NDA I 2015 · GAT',summary:'149 available / 150 source questions · English 50 · Science 49 · GS and World History 50',notice:'Q60 was withdrawn in the official final Series A key; the other 149 questions are scored.'},
 'nda-2014-i-gat':{data:nda2014I,title:'NDA I 2014 · GAT',summary:'149 available / 150 source questions · English 50 · Science 50 · GS 49',notice:'Q150 was withdrawn in the official final Series A key; the other 149 questions are scored.'},
 'nda-2014-ii-gat':{data:nda2014II,title:'NDA II 2014 · GAT',summary:'150 available / 150 source questions · English 50 · Science 49 · GS and World History 51',notice:'All 150 questions are scored against the archived official final Series A key.'},
 'nda-2019-i-gat':{data:nda2019I,title:'NDA I 2019 · GAT',summary:'150 available / 150 source questions · English 50 · Science 47 · GS and World History 53',notice:'All 150 questions are scored against the official final key.'},
 'nda-2019-ii-gat':{data:nda2019II,title:'NDA II 2019 · GAT',summary:'149 available / 150 source questions · Q119 officially withdrawn',notice:'Q119 was withdrawn by UPSC and is omitted; the other 149 questions are scored against the official final key.'},
 'nda-2020-i-ii-gat':{data:nda2020,title:'NDA I & II 2020 · GAT',summary:'149 available / 150 source questions · Q70 officially withdrawn',notice:'This combined I & II paper uses Series B. Q70 was withdrawn by UPSC and is omitted.'},
 'nda-2021-i-gat':{data:nda2021I,title:'NDA I 2021 · GAT',summary:'149 available / 150 source questions · Q58 officially withdrawn',notice:'Q58 was withdrawn by UPSC and is omitted; the other 149 questions are scored against the official final key.'},
 'nda-2021-ii-gat':{data:nda2021II,title:'NDA II 2021 · GAT',summary:'150 available / 150 source questions',notice:'All 150 questions are scored against the official final key; both accepted answers are honoured for Q102.'},
 'nda-2022-i-gat':{data:nda2022I,title:'NDA I 2022 · GAT',summary:'150 available / 150 source questions',notice:'All 150 questions are scored against the official final key.'},
 'nda-2022-ii-gat':{data:nda2022II,title:'NDA II 2022 · GAT',summary:'150 available / 150 source questions',notice:'All 150 questions are scored against the official final key.'},
 'nda-2023-i-gat':{data:nda2023I,title:'NDA I 2023 · GAT',summary:'150 available / 150 source questions · English 50 · Science 49 · GS 51',notice:'All 150 questions are scored against the official final key; alternative accepted answers are honoured.'},
 'nda-2023-ii-gat':{data:nda2023II,title:'NDA II 2023 · GAT',summary:'150 available / 150 source questions',notice:'All 150 questions are scored against the official final key.'},
 'nda-2024-i-gat':{data:nda2024I,title:'NDA I 2024 · GAT',summary:'149 available / 150 source questions · Q101 officially withdrawn',notice:'Q101 was withdrawn by UPSC and is omitted; the other 149 questions are scored against the official final key.'},
 'nda-2024-ii-gat':{data:nda2024II,title:'NDA II 2024 · GAT',summary:'149 available / 150 source questions · Q123 withdrawn',notice:'The complete archived Series A key marks Q123 withdrawn; the other 149 questions are available for scored practice.'},
};

export function generateStaticParams(){
 return [...Object.keys(papers),...reviewedCsePaperSlugs(),...reviewedNdaMathematicsPaperSlugs(),...(cdsGkPilot ? [cdsGkPilot.release.paperId] : [])].map(slug=>({slug}));
}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const cse=reviewedCsePaperBySlug(slug);
 if(cse)return {title:cseTitle(cse)};
 if(cdsGkPilot?.release.paperId===slug)return {title:'CDS II 2025 · General Knowledge'};
 const capf = reviewedCapfPaperBySlug(slug);
 const nda = reviewedNdaMathematicsPaperBySlug(slug);
 if (nda) return {title:ndaMathematicsTitle(nda)};
 if (capf) return { title: `CAPF ${capf.release.source.year} · Paper I` };
 const paper=papers[slug];
 return paper?{title:`${paper.title} — full past paper`}:{};
}

export default async function PastPaperPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const cse=reviewedCsePaperBySlug(slug);
 if(cse)return <CsePastPaperPage paper={cse}/>;
 if(cdsGkPilot?.release.paperId===slug)return <CdsGkPreview paper={cdsGkPilot}/>;
 const capf = reviewedCapfPaperBySlug(slug);
 const nda = reviewedNdaMathematicsPaperBySlug(slug);
 if (nda) return <ReviewedNdaMathematicsPage paper={nda}/>;
 if (capf) return <CapfPastPaperPage paper={capf}/>;
 const paper=papers[slug];
 if(!paper)notFound();
 const cds=paper.data.paperId.startsWith('cds-');
 const preparationExam=cds?'CDS':'NDA';
 const mathematics=paper.data.paperId.endsWith('-mathematics');
 const gatSections = [['Full GAT', null], ['English', 'english'], ['Science', 'science'], ['GS', 'gs']] as const;
 let choices: { label: string; count: number; recipe: PracticeRecipeV4 | PracticeRecipeV5 }[];
 const sectionedGatKey = sectionedNdaGatPaperKey(slug);
 if (sectionedGatKey) {
  choices = gatSections.flatMap(([label, section]) => {
   const paperKeys = [sectionedGatKey];
   const count = resolvePaperKeys(paperKeys, section ?? undefined).length;
   const recipe: PracticeRecipeV5 = {
    version: 5, paperKeys, order: 'newest', count: 'all', durationMinutes: 150,
    ...(section ? { paperSection: section } : {}),
   };
   return count ? [{ label, count, recipe }] : [];
  });
 } else {
  const inventory=getPreparationInventory(preparationExam);
  const currentGatSubjects=slug==='nda-2015-ii-gat'
   ?new Set(inventory.preparationViews.filter(view=>view.paper==='GAT').flatMap(view=>view.subjectIds))
   :undefined;
  choices=(cds?[['Full General Knowledge',null]] as const:mathematics?[['Full Mathematics',null]] as const:gatSections).flatMap(([label,scope])=>{
    const wanted=new Set(paper.data.questions.filter(q=>(!scope||(scope==='gs'?['gs','defence-world-history'].includes(q.preparationScope):q.preparationScope===scope))&&questionEligible(q.id)).map(q=>q.id));
    if(!wanted.size)return [];
    const leaves=inventory.nodes.filter(node=>node.kind==='subtopic'
     &&(!currentGatSubjects||(!node.legacyOnly&&currentGatSubjects.has(node.subjectId)))
     &&node.questionIdsByExam?.[preparationExam].some(id=>wanted.has(id)));
    const covered=new Set(leaves.flatMap(node=>node.questionIdsByExam![preparationExam].filter(id=>wanted.has(id))));
    if(covered.size!==wanted.size)throw new Error(`Incomplete ${paper.title}: ${label}, ${covered.size}/${wanted.size}`);
    const recipe:PracticeRecipeV4={version:4,preparationExam,taxonomyVersion:inventory.taxonomyVersion,subjectIds:[...new Set(leaves.map(node=>node.subjectId))],paths:leaves.map(node=>({subtopicId:node.id,exams:[preparationExam]})),frozenScopes:leaves.map(node=>({id:node.id,subjectId:node.subjectId,label:node.label,parentId:node.parentId,order:node.order,questionIdsByExam:{CSE:[],CAPF:[],CDS:cds?node.questionIdsByExam!.CDS.filter(id=>wanted.has(id)):[],NDA:cds?[]:node.questionIdsByExam!.NDA.filter(id=>wanted.has(id))}})),count:'all',order:'newest',durationMinutes:cds?120:150};
    return [{label,count:wanted.size,recipe}];
  });
 }
 const evidence=paper.data.evidence;
 const bookletUrl=sectionedGatKey ? paper.data.questions[0]?.source?.originalPdfUrl : undefined;
 const answerEvidenceUrl=evidence?.issuerArchiveUrl ?? evidence?.url;
 const official=evidence?.status==='official-final', provisional=evidence?.status==='official-provisional', archived=evidence?.status==='archived-final-key';
 return <><SiteHeader/><main className="original-paper-page"><Link href="/papers">← Practice official papers</Link>
  <header><div className="eyebrow">{official?'Official UPSC final key':provisional?'Official UPSC provisional key':archived?'Archived final key':'Independently verified'}{evidence?.series?` · Series ${evidence.series}`:''}</div><h1>{paper.title}</h1><p>{paper.summary}</p></header>
  <p className="original-paper-notice">{paper.notice} Original wording, question numbers and option order are preserved.</p>
  <OfficialPaperLauncher choices={choices} paperTitle={paper.title} timeLimitLabel={cds?'General Knowledge':mathematics?'Mathematics':'GAT'}/>
  <details className="original-paper-provenance">
   <summary>Source and answer evidence</summary>
   <p>{official?'The available questions use the preserved official UPSC final answer key.':provisional?'The available questions use the preserved official UPSC provisional answer key.':archived?'The complete post-examination key scan covers all four booklet series, records 149 scored questions and marks one withdrawal. Its original issuer URL was not recovered, so it is labelled as an archived final key.':'Available questions were retained after individual review.'}</p>
   {bookletUrl && <p><a href={bookletUrl} target="_blank" rel="noreferrer">Original bilingual booklet</a></p>}
   {(answerEvidenceUrl || evidence?.asset) && <p>
    {answerEvidenceUrl && <a href={answerEvidenceUrl} target="_blank" rel="noreferrer">{evidence?.issuerArchiveUrl ? 'Archived UPSC answer key' : 'Answer evidence'}</a>}
    {answerEvidenceUrl && evidence?.asset && ' · '}
    {evidence?.asset && <a href={evidence.asset} target="_blank" rel="noreferrer">Preserved copy</a>}
   </p>}
   {evidence?.sha256 && <p>Key SHA-256: <code>{evidence.sha256}</code></p>}
  </details>
 </main></>;
}

type ReviewedNdaMathematicsPaper = NonNullable<ReturnType<typeof reviewedNdaMathematicsPaperBySlug>>;

function ndaMathematicsTitle({release:{source}}:ReviewedNdaMathematicsPaper) {
 return 'NDA '+source.session+' '+source.year+' · Mathematics';
}

function ReviewedNdaMathematicsPage({paper}:{paper:ReviewedNdaMathematicsPaper}) {
 const {paperKey,release:{source,evidence,questions}} = paper;
 const title = ndaMathematicsTitle(paper);
 const keyDate = new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(evidence.releasedAt));
 const recipe: PracticeRecipeV5 = {version:5,paperKeys:[paperKey],order:'newest',count:'all',durationMinutes:source.timeMinutes};
 return <><SiteHeader/><main className="original-paper-page">
  <Link href="/papers">← Practice official papers</Link>
  <header><div className="eyebrow">Archived UPSC final key · Series {evidence.series}</div><h1>{title}</h1><p>{evidence.scored} scored / {questions.length} printed</p></header>
  {evidence.droppedQuestions.length > 0 && <p className="original-paper-notice">UPSC dropped Q{evidence.droppedQuestions.join(', Q')}.</p>}
  <OfficialPaperLauncher choices={[{label:'Full Mathematics',count:resolvePaperKeys([paperKey]).length,recipe}]} paperTitle={title} timeLimitLabel="Mathematics"/>
  <details className="original-paper-provenance"><summary>Source and answer evidence</summary>
   <p><a href={source.originalPdfUrl}>Original bilingual booklet</a> · <a href={evidence.asset}>Preserved final key</a> · <a href={evidence.listingUrl}>Archived UPSC listing</a></p>
   <p>{evidence.releaseDateBasis?.startsWith('issuer-') ? 'The archived UPSC key file is dated ' : 'UPSC listed the final key on '}{keyDate}.</p>
  </details>
  <p><Link href="/prepare/NDA?view=nda-maths" prefetch={false}>Practise by topic</Link> · <Link href="/trends?exam=NDA&amp;view=nda-maths" prefetch={false}>Mathematics trends</Link></p>
 </main></>;
}

type ReviewedCapfPaper = NonNullable<ReturnType<typeof reviewedCapfPaperBySlug>>;

function CdsGkPreview({ paper }: { paper: NonNullable<typeof cdsGkPilot> }) {
 const { paperKey, release: { source, evidence, scoring } } = paper;
 const title = `CDS ${source.session} ${source.year} · ${source.paperName}`;
 const count = resolvePaperKeys([paperKey]).length;
 if (count !== source.expectedSlots) throw new Error('Incomplete CDS II 2025 General Knowledge preview.');
 const recipe: PracticeRecipeV5 = {
  version: 5, paperKeys: [paperKey], order: 'newest', count: 'all', durationMinutes: scoring.durationMinutes,
 };
 return <><SiteHeader/><main className="original-paper-page">
  <Link href="/papers">← Practice official papers</Link>
  <header><div className="eyebrow">Official UPSC final key · Series {source.bookletSeries}</div><h1>{title}</h1>
    <p>{count} questions · {scoring.maximumMarks} marks · {scoring.durationMinutes} minutes</p></header>
  <OfficialPaperLauncher choices={[{label:'Full General Knowledge',count,recipe}]} paperTitle={title} timeLimitLabel={source.paperName}/>
  <details className="original-paper-provenance">
    <summary>Source and answer evidence</summary>
    <p><a href={source.questionPaperUrl} target="_blank" rel="noreferrer">Original UPSC booklet</a>
      {' · '}<a href={evidence.url} target="_blank" rel="noreferrer">Official final answer key</a></p>
    <p>The key accepts one option per question. Wrong answers deduct one third of the marks for the question.</p>
    <p>Booklet SHA-256 <code>{source.questionPaperSha256}</code></p>
    <p>Key SHA-256 <code>{evidence.sha256}</code></p>
  </details>
 </main></>;
}

function CapfPastPaperPage({ paper }: { paper: ReviewedCapfPaper }) {
 const { paperKey, release: { source, questions, evidence } } = paper;
 const title = `CAPF ${source.year} · Paper I`;
 const count = resolvePaperKeys([paperKey]).length;
 const recipe: PracticeRecipeV5 = { version: 5, paperKeys: [paperKey], order: 'newest', count: 'all', durationMinutes: 120 };
 const keyType = evidence.status === 'official-final' ? 'final' : 'provisional';
 return <><SiteHeader/><main className="original-paper-page">
   <Link href="/papers">← Practice official papers</Link>
   <header>
     <div className="eyebrow">{evidence.archived ? 'Archived official UPSC' : 'Official UPSC'} {keyType} key · Series {evidence.series}</div>
     <h1>{title}</h1>
     <p>General Ability and Intelligence · {count - evidence.droppedQuestions.length} scored / {questions.length} printed</p>
   </header>
   {evidence.droppedQuestions.length > 0 && <p className="original-paper-notice">UPSC dropped Q{evidence.droppedQuestions.join(', Q')}. These questions appear in the paper and are excluded from scoring.</p>}
   <OfficialPaperLauncher choices={[{ label: 'Full Paper I', count, recipe }]} paperTitle={title} timeLimitLabel="Paper I"/>
   <details className="original-paper-provenance">
     <summary>Source and answer evidence</summary>
     <p><a href={source.originalPdfUrl}>Original bilingual question paper</a> · <a href={evidence.asset}>Preserved {keyType} key</a> · <a href={evidence.url}>{evidence.archived ? 'Archived key source' : 'Official '+keyType+' key on UPSC'}</a></p>
     <p>Key SHA-256 <code>{evidence.sha256}</code></p>
   </details>
   <p><Link href="/exams/CAPF" prefetch={false}>Practise by topic</Link> · <Link href="/trends?exam=CAPF" prefetch={false}>CAPF trends</Link></p>
 </main></>;
}

type ReviewedCsePaper = NonNullable<ReturnType<typeof reviewedCsePaperBySlug>>;

function cseTitle(paper:ReviewedCsePaper) {
 return 'CSE Prelims '+paper.release.source.year+' · '+csePaperName(paper.paper);
}

function CsePastPaperPage({paper}:{paper:ReviewedCsePaper}) {
 const {release,paperKey}=paper;
 const {source,evidence,questions}=release;
 const title=cseTitle(paper);
 const paperName=csePaperName(paper.paper);
 const view=paper.paper==='GS-II'?'cse-csat':'cse-gs';
 const keyType=evidence.status==='official-final'?'final':'provisional';
 const count=resolvePaperKeys([paperKey]).length;
 const recipe:PracticeRecipeV5={version:5,paperKeys:[paperKey],order:'newest',count:'all',durationMinutes:120};
 const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(source.examinationDate));
 return <><SiteHeader/><main className="original-paper-page">
  <Link href="/papers">← Practice official papers</Link>
  <header>
   <div className="eyebrow">{evidence.archived ? 'Archived official UPSC' : 'Official UPSC'} {keyType} key · Series {evidence.series}</div>
   <h1>{title}</h1>
   <p>{count - evidence.droppedQuestions.length - (evidence.scoringExclusion?.questionNumbers.length ?? 0)} scored / {questions.length} printed · {date}</p>
  </header>
  {evidence.droppedQuestions.length > 0 && <p className="original-paper-notice">UPSC dropped Q{evidence.droppedQuestions.join(', Q')}. These questions appear in the paper and do not count toward your score.</p>}
  {evidence.scoringExclusion ? <p className="original-paper-notice">{paperScoringExclusionNotice(evidence.scoringExclusion)}</p> : null}
  <OfficialPaperLauncher choices={[{label:'Full '+paperName,count,recipe}]} paperTitle={title} timeLimitLabel={paperName}/>
  <details className="original-paper-provenance">
   <summary>Source and answer evidence</summary>
   <p><a href={source.originalPdfUrl}>Original bilingual question paper</a> · <a href={evidence.asset}>Preserved {keyType} key</a> · <a href={evidence.url}>{evidence.archived ? 'Archived key source' : 'Official '+keyType+' key on UPSC'}</a></p>
   {evidence.scoringExclusion ? <p><a href={evidence.scoringExclusion.sourceUrl}>Official scoring instructions</a></p> : null}
   <p>Key SHA-256 <code>{evidence.sha256}</code></p>
  </details>
  <p><Link href={'/prepare/CSE?view='+view} prefetch={false}>Practise by syllabus topic</Link> · <Link href={'/trends?exam=CSE&view='+view} prefetch={false}>CSE trends</Link></p>
 </main></>;
}
