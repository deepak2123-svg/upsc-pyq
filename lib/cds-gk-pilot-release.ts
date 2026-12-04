import release from '../content/staging/cds-2025-ii-gk-official-paper.json' with { type: 'json' };

// Build-time opt-in for original-paper preview while thematic approval is pending.
const pilotEnabled = process.env.VERCEL_ENV !== 'production' && process.env.UPSC_CDS_GK_PILOT_PREVIEW === '1';
export const cdsGkPilot = pilotEnabled ? {
  release,
  paperKey: ['CDS', release.source.session, release.source.paperName, release.source.year].join(':'),
} : undefined;

export const cdsGkPilotQuestions = cdsGkPilot ? cdsGkPilot.release.questions.map(question => ({
  ...question,
  originalPaperOnly: true,
  subject: question.source.paperName,
  topic: '',
  subtopic: '',
  sourcePaperName: question.source.paperName,
  sourceMarking: {
    positive: release.scoring.marksPerQuestion,
    negative: release.scoring.negativeMarksPerQuestion,
  },
  boldItalic: question.printedEmphasis?.filter(item => item.style === 'bold-italic').map(item => item.text),
})) : [];
