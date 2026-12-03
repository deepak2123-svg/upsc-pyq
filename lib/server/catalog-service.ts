import { and, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "../../db";
import { questions } from "../../db/schema";
import { questionEligible,questionInGsScope } from '../question-review';
import bank from '../combined-question-bank';
import {isReviewedCapfPaperQuestion,isReviewedCsePaperQuestion,isReviewedNdaMathematicsQuestion} from '../paper-practice-catalog';
import {practiceQuestionMedia} from '../practice-question-media';

export async function getPublishedQuestion(exam: string, year: number, slug: string) {
  if (!questionEligible(slug)) return null;
  if ((exam === 'CSE' && isReviewedCsePaperQuestion(slug)) || (exam === 'CAPF' && isReviewedCapfPaperQuestion(slug)) || (exam === 'NDA' && isReviewedNdaMathematicsQuestion(slug))) {
    const question=bank.questions.find(item=>item.id===slug&&item.exam===exam&&item.year===year);
    if (!question) return null;
    return {id:question.id,exam:question.exam,year:question.year,paper:question.paper,
      sourceQuestionNumber:String(question.questionNumber),subject:question.subject,topic:question.topic,
      subtopic:question.subtopic,stem:question.sourceText,promptLines:question.promptLines,options:question.options,
      correctOption:question.answer,explanation:question.explanation,source:question.source,
      sharedContext:question.sharedContext,underlined:question.underlined,...practiceQuestionMedia(question)};
  }
  if (!questionInGsScope(slug)) return null;
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  const row=(await db.select().from(questions).where(and(
    eq(questions.id, slug),
    eq(questions.workflowStatus, "published"),
    eq(questions.verificationStatus, "verified"),
  )))[0];
  if(!row) return null;
  const q=bank.questions.find(q=>q.id===row.id);
  const corrected=q?{...row,exam:q.exam,year:q.year,paper:q.paper,sourceQuestionNumber:String(q.questionNumber),subject:q.subject,topic:q.topic,subtopic:q.subtopic,stem:q.sourceText,promptLines:q.promptLines,options:q.options,correctOption:q.answer,explanation:q.explanation,source:q.source,sharedContext:q.sharedContext,underlined:q.underlined,...practiceQuestionMedia(q)}:{...row,sharedContext:undefined,underlined:undefined,figure:undefined,optionFigures:undefined};
  return corrected.exam===exam&&corrected.year===year?corrected:null;
}
