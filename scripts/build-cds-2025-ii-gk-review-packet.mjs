import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PAPER_ID = 'cds-2025-ii-gk';
const ARCHIVED_PATH = 'content/cds-2025-ii-gk-official-paper.json';
const stagedArchive = new URL('../content/staging/cds-2025-ii-gk-archived-transcript.json', import.meta.url);
const PACKET_SIZE = 25;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const sha256 = value => createHash('sha256').update(value).digest('hex');

export function readArchivedCds2025IiGkTranscript() {
  return readFileSync(stagedArchive);
}

function sourcePagesFor(evidence) {
  const pages = new Map();
  const { expectedSlots, pdfPageCount } = evidence.sourceIdentity;
  for (const { first, last, pdfPage } of evidence.sourcePageRanges) {
    assert.ok(Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last >= first && last <= expectedSlots,
      'Invalid source question range');
    assert.ok(Number.isInteger(pdfPage) && pdfPage >= 1 && pdfPage <= pdfPageCount, 'Invalid source PDF page');
    for (let number = first; number <= last; number += 1) {
      assert.ok(!pages.has(number), `Source question Q${number} is registered twice`);
      pages.set(number, pdfPage);
    }
  }
  assert.equal(pages.size, expectedSlots, 'The source page register omits a printed question');
  return pages;
}

function printedEmphasisFor(questionNumber, promptLines, sourceEmphasis) {
  const emphasis = [];
  if (sourceEmphasis.boldItalicNotInStem.includes(questionNumber)) {
    const lineIndex = promptLines.findIndex(line => /\bnot\b/.test(line));
    assert.notEqual(lineIndex, -1, `Q${questionNumber} is missing its printed negative`);
    const offset = promptLines[lineIndex].search(/\bnot\b/);
    assert.equal([...promptLines.join(' ').matchAll(/\bnot\b/g)].length, 1, `Q${questionNumber} has ambiguous printed emphasis`);
    emphasis.push({ lineIndex, offset, text: 'not', style: 'bold-italic' });
  }

  const ordinal = sourceEmphasis.ordinals.find(row => row.questionNumber === questionNumber);
  if (ordinal) {
    const { printedDigits, superscript } = ordinal;
    // The archived source uses both plain ordinals and inline TeX.
    const forms = [printedDigits + superscript, `$${printedDigits}^{${superscript}}$`];
    const lineIndex = promptLines.findIndex(line => forms.some(form => line.includes(form)));
    assert.notEqual(lineIndex, -1, `Q${questionNumber} is missing its printed ordinal`);
    const text = forms.find(form => promptLines[lineIndex].includes(form));
    emphasis.push({ lineIndex, offset: promptLines[lineIndex].indexOf(text), text, printedDigits, superscript, style: 'ordinal' });
  }
  return emphasis;
}

export function buildCds2025IiGkReviewPackets({ archivedBytes, evidence, answerNumbers = [] }) {
  assert.equal(evidence.paperId, PAPER_ID);
  assert.equal(evidence.baseline.paperPath, ARCHIVED_PATH);
  assert.equal(sha256(archivedBytes), evidence.baseline.paperSha256, 'Archived paper SHA-256 changed');
  const archived = JSON.parse(archivedBytes);
  const { sourceIdentity, visualComparison } = evidence;
  assert.equal(archived.questions.length, sourceIdentity.expectedSlots, 'Archived question count differs from the booklet');
  assert.equal(archived.questionPaper.sha256, sourceIdentity.questionPaperSha256, 'Source booklet SHA-256 differs from the archive');
  const pages = sourcePagesFor(evidence);
  const corrections = new Map();
  for (const correction of evidence.reproductionCorrections) {
    const { questionNumber, pdfPage } = correction;
    assert.ok(!corrections.has(questionNumber), `Duplicate reproduction correction for Q${questionNumber}`);
    assert.equal(pdfPage, pages.get(questionNumber), `Wrong correction source page for Q${questionNumber}`);
    corrections.set(questionNumber, correction);
  }
  const withAnswer = new Set(answerNumbers);
  for (const number of withAnswer) assert.ok(pages.has(number), `Unknown question requested for answer disclosure Q${number}`);

  // Every output question is an explicit allowlist. Do not spread archival or review records here.
  const questions = archived.questions.map((question, index) => {
    const questionNumber = index + 1;
    const id = evidence.baseline.stagedIdPrefix + String(questionNumber).padStart(3, '0');
    const pdfPage = pages.get(questionNumber);
    assert.equal(question.exam, sourceIdentity.exam, `Wrong exam for Q${questionNumber}`);
    assert.equal(question.year, sourceIdentity.year, `Wrong year for Q${questionNumber}`);
    assert.equal(question.paper, sourceIdentity.session, `Wrong session for Q${questionNumber}`);
    assert.equal(question.questionNumber, questionNumber, 'Archived records are out of printed order');
    assert.equal(question.id, id, `Unexpected archived question ID for Q${questionNumber}`);
    assert.equal(question.source.originalPage, pdfPage, `Wrong archived source page for Q${questionNumber}`);
    assert.equal(question.source.bookletSeries, sourceIdentity.bookletSeries, `Wrong booklet series for Q${questionNumber}`);
    assert.equal(sha256(question.sourceText), question.sourceTextHash, `Archived stem SHA-256 changed for Q${questionNumber}`);

    const correction = corrections.get(questionNumber);
    if (correction) {
      assert.equal(question.sourceTextHash, correction.expectedSourceTextHash, `Stale stem correction for Q${questionNumber}`);
      assert.equal(sha256(JSON.stringify(question.options)), correction.expectedOptionsHash, `Stale choice correction for Q${questionNumber}`);
    }
    const promptLines = correction?.promptLines ?? question.promptLines;
    const options = correction?.options ?? question.options;
    assert.ok(promptLines.length && promptLines.every(line => typeof line === 'string'), `Invalid prompt lines for Q${questionNumber}`);
    assert.deepEqual(Object.keys(options), OPTION_LABELS, `Invalid option labels or order for Q${questionNumber}`);
    assert.ok(Object.values(options).every(option => typeof option === 'string' && option.trim()), `Incomplete options for Q${questionNumber}`);
    const emphasis = printedEmphasisFor(questionNumber, promptLines, visualComparison.printedEmphasis);

    const packetQuestion = { id, questionNumber, sourcePdfPage: pdfPage, promptLines, options };
    if (correction?.codeColumns) packetQuestion.codeColumns = correction.codeColumns;
    if (emphasis.length) packetQuestion.printedEmphasis = emphasis;
    if (withAnswer.has(questionNumber)) {
      assert.ok(OPTION_LABELS.includes(question.answer), `No archived answer for Q${questionNumber}`);
      assert.equal(evidence.answerKey.archivedColumnTranscription.join('')[index], question.answer,
        `Answers disagree for Q${questionNumber}`);
      packetQuestion.officialAnswer = question.answer;
    }
    return packetQuestion;
  });

  const paper = {
    id: PAPER_ID,
    exam: sourceIdentity.exam,
    year: sourceIdentity.year,
    session: sourceIdentity.session,
    paperName: sourceIdentity.paperName,
    bookletSeries: sourceIdentity.bookletSeries,
    language: 'English',
    pdfUrl: sourceIdentity.questionPaperUrl,
    pdfSha256: sourceIdentity.questionPaperSha256,
  };
  const sourceReviewStatus = evidence.workflowState === 'source-review-complete' && visualComparison.secondVisualPass === 'passed'
    ? 'source-verified' : 'draft';
  const packetCount = Math.ceil(questions.length / PACKET_SIZE);
  return Array.from({ length: packetCount }, (_, index) => ({
    version: 1,
    paper,
    sourceReviewStatus,
    packetNumber: index + 1,
    packetCount,
    questions: questions.slice(index * PACKET_SIZE, (index + 1) * PACKET_SIZE),
  }));
}

/** Build the source-only, scored roster that later paper integration will use. */
export function buildCds2025IiGkSourceRoster({ archivedBytes, evidence }) {
  const { sourceIdentity, answerKey } = evidence;
  const numbers = Array.from({ length: sourceIdentity.expectedSlots }, (_, index) => index + 1);
  const packets = buildCds2025IiGkReviewPackets({ archivedBytes, evidence, answerNumbers: numbers });
  assert.ok(packets.every(packet => packet.sourceReviewStatus === 'source-verified'));
  assert.equal(answerKey.status, 'official-final');
  assert.deepEqual(answerKey.droppedNumbers, []);
  return {
    paper: packets[0].paper,
    durationMinutes: sourceIdentity.durationMinutes,
    maximumMarks: sourceIdentity.maximumMarks,
    wrongAnswerPenaltyFraction: sourceIdentity.wrongAnswerPenaltyFraction,
    answerKey: { url: answerKey.url, sha256: answerKey.sha256, seriesPage: answerKey.seriesAPage },
    questions: packets.flatMap(packet => packet.questions).map(question => {
      const { officialAnswer, ...printed } = question;
      const sourceText = printed.promptLines.join('\n');
      return {
        ...printed, sourceText, sourceTextHash: sha256(sourceText),
        optionsHash: sha256(JSON.stringify(printed.options)),
        acceptedAnswers: [officialAnswer], answerHash: sha256(JSON.stringify([officialAnswer])),
      };
    }),
  };
}

function parseArguments(args) {
  const usage = 'Usage: node scripts/build-cds-2025-ii-gk-review-packet.mjs --out <directory> [--answer-for <question number>]';
  const answerNumbers = [];
  let outputDirectory;
  assert.ok(args.length > 0 && args.length % 2 === 0, usage);
  for (let index = 0; index < args.length; index += 2) {
    const [flag, value] = args.slice(index, index + 2);
    if (flag === '--out' && outputDirectory === undefined && value.trim() && !value.startsWith('--')) {
      outputDirectory = resolve(value);
    } else if (flag === '--answer-for' && /^\d+$/.test(value)) {
      answerNumbers.push(Number(value));
    } else {
      throw new Error(usage);
    }
  }
  assert.ok(outputDirectory, usage);
  return { outputDirectory, answerNumbers };
}

function writePackets(outputDirectory, packets) {
  const files = packets.map(packet => ({
    path: join(outputDirectory, `${PAPER_ID}-packet-${String(packet.packetNumber).padStart(2, '0')}.json`),
    data: JSON.stringify(packet, null, 2) + '\n',
  }));
  const pending = files.filter(file => {
    if (!existsSync(file.path)) return true;
    assert.ok(readFileSync(file.path, 'utf8') === file.data, `Refusing to overwrite a different packet at ${file.path}`);
    return false;
  });
  mkdirSync(outputDirectory, { recursive: true });
  for (const file of pending) writeFileSync(file.path, file.data, { flag: 'wx' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { outputDirectory, answerNumbers } = parseArguments(process.argv.slice(2));
    const root = fileURLToPath(new URL('../', import.meta.url));
    const evidence = JSON.parse(readFileSync(join(root, 'content/staging/cds-2025-ii-gk-source-reconciliation.json'), 'utf8'));
    const archivedBytes = readArchivedCds2025IiGkTranscript();
    const packets = buildCds2025IiGkReviewPackets({ archivedBytes, evidence, answerNumbers });
    writePackets(outputDirectory, packets);
    console.log(`Prepared ${packets.length} ${packets[0].sourceReviewStatus} review packets in ${outputDirectory}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
