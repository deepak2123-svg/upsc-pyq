import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const base = 'content/staging/cds-2025-i-gk';
const assignments = read(base + '-classification.json');
const review = read(base + '-source-review.json');
const hash = value => createHash('sha256').update(value).digest('hex');
const sourceDirectory = process.env.CDS_2025_I_GK_SOURCE_DIR;
if (sourceDirectory) {
  assert.equal(hash(readFileSync(`${sourceDirectory}/Question Paper.pdf`)), review.questionPaperSha256);
  assert.equal(hash(readFileSync(`${sourceDirectory}/Answer Key.pdf`)), review.answerKeySha256);
}
const registry = read('content/taxonomy/upsc-prelims-v2-draft.json');
const nodes = new Map(registry.nodes.map(node => [node.id, node]));
const leaves = new Map(registry.nodes.filter(node => node.kind === 'subpart').map(node => {
  const labels = [];
  for (let current = node; current; current = nodes.get(current.parentId)) labels.unshift(current.label);
  return [labels.join('/'), node.id];
}));
const {slots} = JSON.parse(execFileSync(process.execPath, ['scripts/audit-cds-2025-i-gk-options.mjs'], {encoding: 'utf8'}));
const starts = [1,7,14,21,27,35,41,47,56,64,71,81,87,92,98,106,113];
const questions = slots.map(({questionNumber, prompt, options, officialAnswer, sourcePage}) => {
  const path = assignments[questionNumber];
  const taxonomyId = leaves.get(path);
  assert.ok(taxonomyId, `Unknown taxonomy leaf for Q${questionNumber}`);
  assert.deepEqual(Object.keys(options), ['A','B','C','D']);
  assert.ok(Object.values(options).every(option => option.trim()));
  assert.ok(options[officialAnswer], `No option at keyed letter for Q${questionNumber}`);
  const [subject, taxonomyHead, taxonomyChapter, taxonomySubtopic] = path.split('/');
  const sourceText = prompt.replace(/\u00a0/g, ' ').trim();
  return {
    id: `cds-2025-i-gk-${String(questionNumber).padStart(3, '0')}`,
    exam: 'CDS', year: 2025, paper: 'I', origin: 'pyq', questionNumber,
    subject, topic: taxonomyChapter, subtopic: taxonomySubtopic,
    taxonomyHead, taxonomyChapter, taxonomySubtopic, taxonomyId, taxonomyVersion: registry.version,
    preparationScope: 'gs', sourceText, sourceTextLocked: true,
    difficulty: 'Moderate', requiresFigure: false, figureKey: null, figureAlt: null,
    additionalPaths: [], classificationTags: subject === 'Current Affairs' ? 'Event-based' : 'Static',
    sourceTextHash: hash(sourceText),
    promptLines: sourceText.split('\n'), options, answer: officialAnswer,
    explanation: `Official Series A key: ${officialAnswer} (${options[officialAnswer]}).`,
    source: {
      exam: 'CDS', year: 2025, paper: 'I', questionNumber,
      bookletSeries: 'A',
      bookletCode: review.bookletCode,
      originalPdfSha256: review.questionPaperSha256,
      originalPage: sourcePage ?? 3 + starts.findLastIndex(start => start <= questionNumber) * 2,
      answerStatus: review.answerKeyStatus,
      keySha256: review.answerKeySha256,
      keyPage: review.answerKeyPage,
      officialAcceptedOptions: [officialAnswer],
      displayedAcceptedOptions: [officialAnswer],
      optionsReordered: false,
    },
  };
});
assert.equal(questions.length, review.sourceSlots);
assert.equal(new Set(questions.map(question => question.id)).size, 120);
const evidence = {status: review.answerKeyStatus, series: review.bookletSeries, sha256: review.answerKeySha256};
const bytes = JSON.stringify({paperId: review.paperId, workflowState: review.workflowState, evidence, questions}, null, 2) + '\n';
const output = base + '-import-draft.json';
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8').replace(/\r\n/g, '\n'), bytes);
else writeFileSync(output, bytes);
console.log(`Validated ${questions.length} classified draft records.`);
