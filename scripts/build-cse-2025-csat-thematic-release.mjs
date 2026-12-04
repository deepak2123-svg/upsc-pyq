import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import paper from '../content/cse-2025-csat-official-paper.json' with { type: 'json' };
import register from '../content/audits/cse-2025-csat-paper-register.json' with { type: 'json' };
import policy from '../content/cse-2025-csat-official-review-policy.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const revision = 'cse-2025-csat-thematic-v1';
const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sha256Json = value => sha256(JSON.stringify(value));
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

function sourceEvidence() {
  const expectedQuestionNumbers = register.expectedQuestionNumbers;
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 80 }, (_, index) => index + 1));
  assert.deepEqual(paper.questions.map(question => question.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(Object.keys(policy).sort(), paper.questions.map(question => question.id).sort());
  const rows = paper.questions.map((original, index) => {
    const { id: questionId, questionNumber: number } = original;
    const label = `${paper.paperId} Q${number}`;
    const question = catalogue.get(questionId);
    const slot = register.printedQuestionSlots[index];
    const review = questionReview(questionId);
    assert.ok(question && questionEligible(questionId), `Missing eligible canonical question for ${label}.`);
    assert.deepEqual([slot.number, slot.canonicalId, slot.disposition], [number, questionId, 'official-final'], label);
    assert.deepEqual(review, policy[questionId], `Official review policy changed for ${label}.`);
    for (const key of ['id', 'exam', 'year', 'paper', 'questionNumber', 'sourceText', 'sourceTextHash', 'promptLines', 'options', 'sharedContext', 'figureKey', 'optionFigures']) {
      assert.deepEqual(question[key], original[key], `Canonical ${key} changed for ${label}.`);
    }
    for (const item of [original, question]) {
      assert.deepEqual(item.source.originalPages, slot.sourcePages, `Source pages changed for ${label}.`);
      assert.equal(item.source.originalPage, slot.questionPage, `Question page changed for ${label}.`);
      assert.equal(item.source.originalPdfSha256, paper.source.originalPdfSha256, `Question booklet changed for ${label}.`);
      assert.equal(item.source.keySha256, paper.evidence.sha256, `Answer key changed for ${label}.`);
      assert.equal(item.source.answerStatus, 'official-final', `Answer disposition changed for ${label}.`);
    }
    assert.equal(sha256(original.sourceText), original.sourceTextHash, `Source text hash changed for ${label}.`);
    assert.deepEqual(acceptedAnswerOptions(question), acceptedAnswerOptions(original), `Accepted answers changed for ${label}.`);
    return {
      number, questionId, paperId: paper.paperId, expectedSourceTextHash: original.sourceTextHash,
      expectedOptionsHash: sha256Json(original.options), expectedAnswerHash: sha256Json(acceptedAnswerOptions(original).sort()),
      expectedSharedContextHash: original.sharedContext ? sha256Json(original.sharedContext) : null,
    };
  });
  return {
    rows, papers: [{ paperId: paper.paperId, exam: paper.source.exam, year: paper.source.year, expectedQuestionNumbers,
      questionSlots: rows.map(({ number, questionId }) => ({ number, questionId, disposition: 'official-final',
        evidence: `CSE 2025 GS Paper II official final key, Series ${paper.evidence.series}, printed Q${number}, SHA-256 ${paper.evidence.sha256}.`,
      })),
    }],
  };
}

export function buildCse2025CsatThematicRelease(first, second, adjudication) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: sourceEvidence(),
    reviewerIds: ['csat_semantic_a', 'csat_semantic_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      'Usage: node --import tsx scripts/build-cse-2025-csat-thematic-release.mjs [--write | --check] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]');
    const sourceVerifier = fileURLToPath(new URL('build-cse-csat-official-paper.mjs', import.meta.url));
    execFileSync(process.execPath, [sourceVerifier, '2025', '--check'], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'ignore', 'inherit'] });
    const result = buildCse2025CsatThematicRelease(...positionals.map(readJson));
    process.stdout.write(JSON.stringify(result.report, null, 2) + '\n');
    if (!result.release) process.exitCode = 2;
    else if (values.write || values.check) {
      if (values.evidence) writeFileSync(values.evidence, JSON.stringify(result.evidence, null, 2) + '\n', { flag: 'wx' });
      writeThematicPlacementRelease(result.release, { checkOnly: values.check });
    }
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
