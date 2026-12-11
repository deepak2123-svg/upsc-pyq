import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedQuestion } from "../../../../../lib/server/catalog-service";
import { getCapfSourceQuestionPath } from "../../../../../lib/capf-source-catalog";
import { SiteHeader } from "../../../../components/site-header";
import {PracticeOptionContent} from '../../../../components/practice-option-content';
import {PracticePromptView} from '../../../../components/practice-prompt-view';
import {formatPracticePrompt} from '../../../../../lib/practice-prompt';

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ exam: string; year: string; slug: string }> }): Promise<Metadata> {
  const { exam, year, slug } = await params;
  const question = await getPublishedQuestion(exam.toUpperCase(), Number(year), slug);
  const sourcePath = question?.exam === "CAPF" ? getCapfSourceQuestionPath(question.id) : null;
  return question ? { title: `${exam.toUpperCase()} ${year} PYQ: ${sourcePath?.subject ?? question.subject}`, description: question.stem, alternates: { canonical: `/pyqs/${exam}/${year}/${slug}` } } : { title: "PYQ under editorial review", robots: { index: false, follow: false } };
}

export default async function PublishedPyqPage({ params }: { params: Promise<{ exam: string; year: string; slug: string }> }) {
  const { exam, year: rawYear, slug } = await params;
  const year = Number(rawYear);
  const question = await getPublishedQuestion(exam.toUpperCase(), year, slug);
  if (!question) return <><SiteHeader /><main className="public-article"><div className="eyebrow">PYQ archive</div><h1>This question is not published.</h1><p>Its source or answer still needs editorial verification.</p><p><Link href={"/exams/" + exam}>Browse {exam.toUpperCase()} PYQs →</Link></p></main></>;
  const options = question.options as Record<string, string>;
  const originalPdf=question.source.questionPaperUrl??question.source.originalPdf;
  const originalPage=question.source.originalPage;
  const sourceHref=typeof originalPdf==='string'&&originalPdf.startsWith('https://')
    ? originalPdf+(typeof originalPage==='number'?'#page='+originalPage:'') : undefined;
  const sourcePath = question.exam === "CAPF" ? getCapfSourceQuestionPath(question.id) : null;
  return <><SiteHeader /><main className="public-article"><div className="eyebrow">{question.exam} {question.year} · {question.paper} · Question {question.sourceQuestionNumber}</div><h1>{sourcePath?.subject ?? question.subject} PYQ</h1><PracticePromptView blocks={formatPracticePrompt(question.promptLines,{options,sharedContext:question.sharedContext})} className="pyq-stem" figure={question.figure} underlined={question.underlined}/><div className="pyq-options">{Object.entries(options).map(([key, value]) => <div className="option" key={key}><span className="option-key">{key}</span><span><PracticeOptionContent value={value} src={question.optionFigures?.[key]}/></span></div>)}</div>{question.explanation && !/pending editorial review/i.test(question.explanation) && <><h2>Explanation</h2><p>{question.explanation}</p></>}{sourceHref&&<p><a href={sourceHref}>Original question booklet{typeof originalPage==='number'?' · PDF page '+originalPage:''}</a></p>}{sourcePath && <p><Link href={"/exams/CAPF?scope=" + encodeURIComponent(sourcePath.subtopicId)}>Practise {sourcePath.subtopic} →</Link></p>}<p><Link href={"/exams/" + question.exam}>More {question.exam} PYQs →</Link></p></main></>;
}
