import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { ndaMathematicsChapters, NDA_MATHEMATICS_HEAD, NDA_MATHEMATICS_TAXONOMY_VERSION } from '../lib/nda-mathematics-taxonomy.ts';

const paperId = process.argv[2];
assert.match(paperId ?? '', /^nda-\d{4}-(?:i{1,2}|i-ii)-mathematics$/);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const write = (path, value) => {
  const content = JSON.stringify(value, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    assert.equal(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'), content, path);
  } else {
    writeFileSync(path, content);
  }
};
const sha256 = value => createHash('sha256').update(value).digest('hex');
const slug = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const auditBase = 'content/audits/' + paperId;
const { source, key, reviewedAt, reviewMethod, questions: reviewed } = read('content/staging/' + paperId + '-reviewed.json');
const leaves = new Set(ndaMathematicsChapters.flatMap(([chapter, subtopics]) => subtopics.map(subtopic =>
  'subtopic:nda-mathematics:nda-mathematics:' + slug(chapter) + ':' + slug(subtopic),
)));
const count = 120;
const year = source.year;
const session = source.session;
const paper = session + ' Mathematics';
const book = 'NDA ' + session + ' ' + year + ' Mathematics, Series ' + source.bookletSeries;
assert.equal(paperId, 'nda-' + year + '-' + session.toLowerCase().replace(' & ', '-') + '-mathematics');
const keyCells = key.firstPassColumns.flat();
assert.deepEqual(reviewed.map(row => row.number), Array.from({length:count}, (_,i) => i + 1));
assert.equal(sha256(readFileSync('public' + key.asset)), key.sha256);
assert.deepEqual(key.firstPassColumns.flat(), key.firstPassColumns.flatMap((_, column) => key.secondPassRows.map(row => row[column])));
assert.equal(key.firstPassColumns.flat().length, count);

const questions = reviewed.map(row => {
  assert.ok(leaves.has(row.primary.id), 'Invalid primary leaf for Q' + row.number);
  assert.equal(Object.keys(row.options).join(''), 'ABCD');
  assert.ok(Object.values(row.options).every(Boolean));
  assert.ok(row.rationale && row.placementReview && row.promptLines?.length);
  const answers = row.acceptedAnswers;
  const keyCell = keyCells[row.number - 1];
  assert.deepEqual(answers, keyCell === 'X' ? [] : keyCell.split('/'));
  assert.ok(answers.every(letter => Object.hasOwn(row.options, letter)));
  const id = paperId.replace(/-mathematics$/, '-maths-') + row.number;
  const promptLines = [...(row.sharedContext?.promptLines ?? []), ...row.promptLines];
  const sourceText = promptLines.join('\n');
  const status = answers.length ? 'official-final' : 'withdrawn';
  const figureSha256 = row.figureKey && sha256(readFileSync('public' + row.figureKey));
  const optionFigureSha256 = row.optionFigures && Object.fromEntries(Object.entries(row.optionFigures).map(([letter,path])=>{
    assert.ok(Object.hasOwn(row.options,letter));
    return [letter,sha256(readFileSync('public' + path))];
  }));
  const originalPages = row.pdfPages ?? [row.pdfPage];
  assert.ok(originalPages.includes(row.pdfPage));
  return {
    id, origin:'pyq', sourceTextLocked:true, sourceText, sourceTextHash:sha256(sourceText),
    exam:'NDA', year, paper, questionNumber:row.number, subject:'Mathematics',
    topic:row.primary.chapter, subtopic:row.primary.leaf,
    taxonomyHead:NDA_MATHEMATICS_HEAD, taxonomyChapter:row.primary.chapter, taxonomySubtopic:row.primary.leaf,
    taxonomyId:row.primary.id, taxonomyVersion:NDA_MATHEMATICS_TAXONOMY_VERSION,
    difficulty:'Moderate', promptLines, ...(row.sharedContext && { sharedContext:row.sharedContext }),
    options:row.options, answer:answers[0] ?? '', acceptedAnswers:answers,
    explanation:answers.length
      ? 'UPSC final key, Series A Q' + row.number + ': ' + answers.join(' / ') + '.'
        + (row.editorialCaveat ? ' Editorial note. ' + row.editorialCaveat : '')
      : 'UPSC dropped this question from scoring.',
    requiresFigure:Boolean(row.figureKey), figureKey:row.figureKey ?? null, figureAlt:row.figureAlt ?? null,
    ...(row.figureAfter && {figureAfter:row.figureAfter}),
    ...(row.optionFigures && {optionFigures:row.optionFigures}),
    additionalPaths:[], preparationScope:'maths', classificationTags:['Static'],
    source:{
      dataset:book, exam:'NDA', year, session, paper,
      questionNumber:row.number, questionPaperUrl:source.originalPdfUrl, originalPdfSha256:source.originalPdfSha256,
      originalPage:row.pdfPage, originalPages, printedPage:row.printedPage ?? row.pdfPage, ...(figureSha256 && {figureSha256}),
      ...(optionFigureSha256 && {optionFigureSha256}),
      bookletSeries:'A', paperCode:source.bookletCode, examDate:source.examinationDate, answerStatus:status,
      answerSource:key.url, keyPage:1, keySha256:key.sha256, officialAcceptedOptions:answers, displayedAcceptedOptions:answers,
      optionsReordered:false, classificationRationale:row.rationale, secondPass:row.placementReview, reviewedAt,
      ...(row.editorialCaveat && {editorialCaveat:row.editorialCaveat}),
    },
  };
});
const droppedQuestions = questions.filter(q => !q.acceptedAnswers.length).map(q => q.questionNumber);
const expectedDrops = keyCells.flatMap((cell,index) => cell === 'X' ? [index+1] : []);
assert.deepEqual(droppedQuestions, key.droppedQuestions ?? expectedDrops);
assert.equal(count-droppedQuestions.length, key.scored ?? count-expectedDrops.length);
const evidence = {
  status:'official-final', issuer:'Union Public Service Commission', releasedAt:key.releasedAt,
  url:key.url, listingUrl:key.listingUrl, asset:key.asset, sha256:key.sha256, archived:true, page:1, series:'A',
  totalQuestions:count, droppedQuestions, scored:count-droppedQuestions.length, provenance:key.provenance,
  ...(key.officialUrl && {officialUrl:key.officialUrl}),
  ...(key.releaseDateBasis && {releaseDateBasis:key.releaseDateBasis}),
};
const policy = Object.fromEntries(questions.map(q => [q.id,{
  status:q.source.answerStatus, revision:1, contentRevision:0, preparationScope:'maths',
  ...(q.source.answerStatus === 'withdrawn' && {exclusionReason:'UPSC dropped this question in the official final key. It is excluded from scoring.'}),
}]));
const placements = questions.filter(q => q.acceptedAnswers.length).map(q => ({
  questionId:q.id, target:'NDA', status:'approved', subtopicId:q.taxonomyId,
  rationale:q.source.classificationRationale, confidence:'high', secondPass:q.source.secondPass,
}));
const slots = questions.map(q => ({
  number:q.questionNumber, canonicalQuestionId:q.id, accountingAction:'new',
  disposition:q.source.answerStatus, sourcePages:q.source.originalPages,
  reproduction:{sourceTextHash:q.sourceTextHash, optionsHash:sha256(JSON.stringify(q.options)),
    ...(q.source.figureSha256 && {figureKey:q.figureKey,figureSha256:q.source.figureSha256}),
    ...(q.source.optionFigureSha256 && {optionFigures:q.optionFigures,optionFigureSha256:q.source.optionFigureSha256})},
  classification:{primaryId:q.taxonomyId, rationale:q.source.classificationRationale, secondPass:q.source.secondPass},
  answerEvidence:{
    page:1, acceptedOptions:q.acceptedAnswers, optionTexts:q.acceptedAnswers.map(letter => q.options[letter]),
    twoPassAudit:auditBase + '-key-transcriptions.json',
    ...(q.source.editorialCaveat && {editorialCaveat:q.source.editorialCaveat}),
  },
}));
const register = {
  paperId, workflowState:'source-review-complete', source, evidence, reviewedAt,
  reviewer:'Codex', reviewMethod:reviewMethod ?? 'Compare the English scan to the structured transcription and reread the mathematical notation, option letters, and shared contexts in a separate same-reviewer pass.',
  expectedQuestionNumbers:questions.map(q => q.questionNumber), questionSlots:slots,
  reconciliation:{
    newSourceOccurrences:count, reusedSourceOccurrences:0, unresolvedSourceSlots:0, duplicateAliases:[],
    dispositionCounts:{'official-final':evidence.scored,'official-provisional':0,'reasoned-verified':0,withdrawn:droppedQuestions.length,duplicate:0,quarantined:0},
    eligibleUniqueQuestionCount:evidence.scored, excludedQuestionNumbers:droppedQuestions,
  },
};
write('content/' + paperId + '-official-paper.json', {version:1,paperId,source,evidence,baselines:{},questions});
write('content/' + paperId + '-official-review-policy.json',policy);
write('content/' + paperId + '-preparation-placements.json',placements);
write(auditBase + '-paper-register.json',register);
write(auditBase + '-key-transcriptions.json',{paperId,evidence,firstPassColumns:key.firstPassColumns,secondPassRows:key.secondPassRows,mismatches:[],...(key.visualReview && {visualReview:key.visualReview})});
console.log(paperId, count, 'printed,', evidence.scored, 'scored');
