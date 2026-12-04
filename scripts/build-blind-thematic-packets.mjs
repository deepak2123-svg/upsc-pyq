import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getPreparationInventory } from '../lib/preparation-catalog.ts';
import { PREPARATION_EXAMS } from '../lib/preparation-exams.ts';

const [sourcePath, outputDir] = process.argv.slice(2);
assert.ok(sourcePath && outputDir && process.argv.length === 4,
  'Usage: node --import tsx scripts/build-blind-thematic-packets.mjs PAPER.json NEW_OUTPUT_DIRECTORY');
const { paperId, source, questions } = JSON.parse(readFileSync(sourcePath, 'utf8'));
const { exam, year, bookletSeries, bookletCode, examinationDate, originalPdfUrl, originalPdfSha256 } = source;
const expectedCount = source.expectedQuestions ?? source.expectedQuestionCount;
assert.ok(Number.isInteger(expectedCount) && expectedCount > 0, 'The paper must declare its original printed question count.');
assert.equal(questions.length, expectedCount, 'The declared source count differs from the transcription.');
assert.deepEqual(questions.map(question => question.source?.printedQuestionNumber ?? question.source?.questionNumber ?? question.questionNumber),
  Array.from({ length: questions.length }, (_, index) => index + 1), 'Printed slots must be complete and sequential.');
assert.equal(new Set(questions.map(question => question.id)).size, questions.length, 'Source IDs must be unique.');

mkdirSync(outputDir);
const write = (name, data) => writeFileSync(join(outputDir, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const packetSize = 25;
for (let offset = 0; offset < questions.length; offset += packetSize) {
  const rows = questions.slice(offset, offset + packetSize).map(question => {
    const { id: questionId, sourceText, sourceTextHash, promptLines, options, sharedContext, figureKey, optionFigures,
      figureAfter, underlined, boldItalic, codeColumns } = question;
    const { originalPage, originalPages, answerStatus } = question.source;
    const number = question.source.printedQuestionNumber ?? question.source.questionNumber ?? question.questionNumber;
    assert.ok(sourceText && promptLines?.length && Object.keys(options ?? {}).length === 4, `Incomplete review material at Q${number}.`);
    assert.ok(!question.requiresFigure || figureKey || optionFigures || sharedContext?.figureKey,
      `Required figure is unavailable at Q${number}.`);
    return { number, questionId, sourceTextHash, sourceText, promptLines, options, originalPage, originalPages,
      ...(sharedContext ? { sharedContext: {
        id: sharedContext.id, promptLines: sharedContext.promptLines, figureKey: sharedContext.figureKey,
      } } : {}),
      figureKey, optionFigures, figureAfter, underlined, boldItalic, codeColumns,
      ...(answerStatus === 'withdrawn' ? { disposition: 'withdrawn' } : {}),
    };
  });
  write(`packet-${offset / packetSize + 1}.json`, { paperId, exam, year, bookletSeries, bookletCode, examinationDate,
    originalPdfUrl, originalPdfSha256, paper: source.paperNumber, rows });
}

for (const [layout, pdfPreview] of [['pdf', '1'], ['legacy', '0']]) {
  process.env.UPSC_PDF_GS_PREVIEW = pdfPreview;
  for (const exam of PREPARATION_EXAMS) {
    const { nodes, subjects, preparationViews, taxonomyVersion } = getPreparationInventory(exam);
    const scopes = new Map([...subjects, ...nodes].map(scope => [scope.id, scope]));
    for (const view of preparationViews) {
      const leaves = nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly && view.subjectIds.includes(node.subjectId));
      const lines = leaves.map(leaf => {
        const labels = [leaf.label];
        for (let ancestor = scopes.get(leaf.parentId); ancestor; ancestor = scopes.get(ancestor.parentId)) labels.unshift(ancestor.label);
        return `${leaf.id}\t${labels.filter(Boolean).join(' → ')}`;
      });
      const filename = layout === 'pdf' ? `${view.id}.tsv` : `${view.id}-legacy.tsv`;
      writeFileSync(join(outputDir, filename), `${view.id}\t${taxonomyVersion}\n${lines.join('\n')}\n`, { flag: 'wx' });
    }
  }
}

console.log(`${questions.length} printed slots in ${Math.ceil(questions.length / packetSize)} blind packets.`);
