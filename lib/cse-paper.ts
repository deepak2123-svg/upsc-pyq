export const CSE_GS_PAPER = 'GS Paper I';
export const CSE_CSAT_PAPER = 'GS Paper II / CSAT';
export const DROPPED_BY_UPSC = 'Dropped by UPSC';

export type PaperScoringExclusion = { questionNumbers: number[]; reason: string; sourceUrl: string };

export function paperScoringExclusionNotice(exclusion: PaperScoringExclusion) {
  const numbers = exclusion.questionNumbers.map(number => 'Q'+number).join(', ');
  return numbers+' · '+exclusion.reason+'.';
}

export function isCseCsat(question: { exam: string; paper: string }) {
  return question.exam === 'CSE' && question.paper === 'GS-II';
}

export function csePaperName(paper: string) {
  return paper === 'GS-II' ? CSE_CSAT_PAPER : CSE_GS_PAPER;
}
