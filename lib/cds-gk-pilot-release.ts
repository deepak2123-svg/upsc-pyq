import release from '../content/staging/cds-2025-ii-gk-official-paper.json' with { type: 'json' };
import thematicLedger from '../content/thematic-placement-releases.json' with { type: 'json' };
import type { ThematicPlacementRelease } from './thematic-placement-releases';

export const cdsGkThematicRevision = 'cds-2025-ii-gk-thematic-v1';
const published = (thematicLedger.releases as ThematicPlacementRelease[]).find(row => row.revision === cdsGkThematicRevision);
const classifications = new Map(published?.sourceClassifications?.map(row => [row.questionId, row]));
if (published) {
  const placements = published.placements.filter(row => row.viewId === 'cds-gk' && row.target === 'CDS');
  const byId = new Map(placements.map(row => [row.questionId, row]));
  if (placements.length !== release.questions.length || byId.size !== release.questions.length || release.questions.some(question => {
    const row = byId.get(question.id);
    return !row?.primaryLeafId || !row.legacy?.primaryLeafId
      || row.expectedSourceTextHash !== question.sourceTextHash || row.expectedOptionsHash !== question.optionsHash
      || row.expectedAnswerHash !== question.answerHash;
  })) {
    throw new Error('The CDS II 2025 GK thematic release does not cover the complete verified paper in both layouts.');
  }
  if (classifications.size !== release.questions.length || release.questions.some(question => !classifications.has(question.id))) {
    throw new Error('The CDS II 2025 GK source classifications do not cover the complete paper.');
  }
}

// Local original-paper preview is available while the thematic evidence is reviewed.
const sourcePreview = process.env.VERCEL_ENV !== 'production' && process.env.UPSC_CDS_GK_PILOT_PREVIEW === '1';
const pilotEnabled = Boolean(published) || sourcePreview;
export const cdsGkPilot = pilotEnabled ? {
  release,
  paperKey: ['CDS', release.source.session, release.source.paperName, release.source.year].join(':'),
} : undefined;

export const cdsGkPilotQuestions = cdsGkPilot ? cdsGkPilot.release.questions.map(question => {
  const classification = classifications.get(question.id);
  return {
    ...question,
    originalPaperOnly: !published,
    ...(classification ? {
      classificationTags: [classification.tag],
      classificationRevision: cdsGkThematicRevision,
      preparationScope: classification.scope,
    } : {}),
    subject: question.source.paperName,
    topic: '',
    subtopic: '',
    sourcePaperName: question.source.paperName,
    sourceMarking: {
      positive: release.scoring.marksPerQuestion,
      negative: release.scoring.negativeMarksPerQuestion,
    },
    boldItalic: question.printedEmphasis?.filter(item => item.style === 'bold-italic').map(item => item.text),
  };
}) : [];
