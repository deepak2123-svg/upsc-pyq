import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const paper = read('content/staging/cds-2025-i-gk-source-review.json');
const candidates = read('content/taxonomy/prelims-import-staging.json').candidates
  .filter(({identityCandidate: id}) => id?.exam === 'CDS' && id.year === 2025 && id.paper === '1');
const answerKey = paper.officialSeriesAColumns.join('').replace(/\s/g, '');
assert.match(answerKey, /^[A-D]{120}$/);
assert.equal(paper.officialSeriesARowReread.length, 20);
for (const [rowIndex, row] of paper.officialSeriesARowReread.entries()) {
  assert.match(row, /^[A-D]{6}$/);
  for (const [column, letter] of [...row].entries()) {
    const index = column * 20 + rowIndex;
    assert.equal(letter, answerKey[index], `Series A key reread differs at Q${index + 1}`);
  }
}
assert.deepEqual(candidates.map(row => row.identityCandidate.questionNumber),
  Array.from({length: 120}, (_, index) => index + 1));

const confirmed = new Map(paper.findings.map(item => [item.questionNumber, item]));
const splitPoints = [
  [1,4], [7,11], [14,17], [21,24], [27,31], [35,38],
  [42,44], [47,51], [56,61], [64,67], [71,76], [81,84],
  [87,90], [92,95], [98,101], [106,109], [113,117],
];
const ocrPath = process.argv[2];
const scanned = new Map();
if (ocrPath) {
  const pages = read(ocrPath).pages.filter(page => page.paper === '2025-1');
  for (const [index, [first, right]] of splitPoints.entries()) {
    const pageNumber = 3 + 2 * index;
    const page = pages.find(item => item.page === pageNumber);
    assert.ok(page, `Missing OCR page ${pageNumber}`);
    const end = splitPoints[index + 1]?.[0] ?? 121;
    for (const [start, stop, isRight] of [[first, right, false], [right, end, true]]) {
      const lines = page.lines.filter(line => (line.left >= page.image_width * .44) === isRight)
        .sort((a, b) => Math.round(a.top / 4) - Math.round(b.top / 4) || a.left - b.left);
      const markers = lines.flatMap((line, position) => {
        const match = line.text.match(/^\(([a-d])\)/i);
        return match ? [{position, label: match[1].toUpperCase()}] : [];
      });
      const expected = 'ABCD'.repeat(stop - start);
      const canAlign = markers.map(marker => marker.label).join('') === expected;
      for (let number = start; number < stop; number++) {
        const options = {};
        if (canAlign) {
          const offset = (number - start) * 4;
          for (const [index, marker] of markers.slice(offset, offset + 4).entries()) {
            const limit = index === 3 ? marker.position + 1 : markers[offset + index + 1].position;
            options[marker.label] = lines.slice(marker.position, limit).map(line => line.text)
              .join(' ').replace(/^\([a-d]\)\s*/i, '');
          }
        }
        scanned.set(number, {pageNumber, options, canAlign});
      }
    }
  }
}
const slots = candidates.map((row, index) => {
  const questionNumber = index + 1;
  const officialAnswer = answerKey[index];
  const correction = confirmed.get(questionNumber);
  if (correction?.officialAnswer) assert.equal(correction.officialAnswer, officialAnswer);
  return {
    questionNumber,
    officialAnswer,
    stagedAnswer: row.secondaryAnswer,
    stagedOptionAtOfficialLetter: row.options[officialAnswer],
    prompt: correction?.printedPrompt ?? row.sourceText,
    options: correction?.printedOptions ?? row.options,
    sourcePage: correction?.sourcePage ?? scanned.get(questionNumber)?.pageNumber ?? null,
    optionOcrAid: scanned.get(questionNumber)?.options ?? null,
    requiresVisualComparison: true,
  };
});

const disagreements = slots.filter(slot => slot.officialAnswer !== slot.stagedAnswer)
  .map(slot => slot.questionNumber);
console.log(JSON.stringify({paperId: paper.paperId, disagreements, slots}, null, 2));
