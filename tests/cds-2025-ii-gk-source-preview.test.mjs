import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import release from '../content/staging/cds-2025-ii-gk-official-paper.json' with { type: 'json' };
import ledger from '../content/thematic-placement-releases.json' with { type: 'json' };
import { normalizeMathDelimiters } from '../lib/math-text-normalizer.ts';

const paperKey = 'CDS:II:General Knowledge:2025';
const previewEnv = 'UPSC_CDS_GK_PILOT_PREVIEW';
const thematicRelease = ledger.releases.find(row => row.revision === 'cds-2025-ii-gk-thematic-v1');

test('the full original paper is public once its thematic release is present', () => {
  const probe = [
    "import { isPaperPracticeKey } from './lib/paper-practice-catalog.ts';",
    `assert.equal(isPaperPracticeKey('${paperKey}'), ${Boolean(thematicRelease)});`,
  ].join('\n');
  for (const env of [{ VERCEL_ENV: '', [previewEnv]: '' }, { VERCEL_ENV: 'production', [previewEnv]: '1' }]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '--eval',
      "import assert from 'node:assert/strict';\n" + probe], { env: { ...process.env, ...env }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
});

test('the shared formatter recognizes imported inline TeX and preserves currency', () => {
  assert.equal(normalizeMathDelimiters('Speed $v_1$'), 'Speed \\(v_1\\)');
  assert.equal(normalizeMathDelimiters('$\\frac{v_1+v_2}{2}$'), '\\(\\frac{v_1+v_2}{2}\\)');
  assert.equal(normalizeMathDelimiters('From $10 to $20, then use $106^{th}$'),
    'From $10 to $20, then use \\(106^{th}\\)');
  assert.equal(normalizeMathDelimiters('\\(x_1\\)'), '\\(x_1\\)');
});

test('the original-paper route serves 120 source-locked questions and grades all 480 options', async () => {
  process.env[previewEnv] = '1';
  process.env.VERCEL_ENV = 'preview';
  const [{ POST: snapshots }, { POST: grade }, { getPaperPracticeRows }, { pyqQuestions }] = await Promise.all([
    import('../app/api/practice-snapshots/route.ts'),
    import('../app/api/practice/grade/route.ts'),
    import('../lib/paper-practice-catalog.ts'),
    import('../lib/pyq-catalog.ts'),
  ]);
  function post(handler, body) {
    return handler(new Request('http://localhost/', { method: 'POST', body: JSON.stringify(body) }));
  }

  const row = getPaperPracticeRows().find(candidate => candidate.id === 'CDS:II:General Knowledge');
  assert.equal(row.counts[2025], 120);
  assert.deepEqual(row.coverage[2025], { available: 120, printed: 120, detailsPath: '/papers/cds-2025-ii-gk' });

  const response = await post(snapshots, {
    version: 5, paperKeys: [paperKey], count: 'all', order: 'newest', durationMinutes: 120,
  });
  assert.equal(response.status, 201);
  const snapshot = await response.json();
  assert.equal(snapshot.matchingCount, 120);
  assert.equal(snapshot.recipe.durationMinutes, 120);
  assert.deepEqual(snapshot.questions.map(question => question.id), release.questions.map(question => question.id));
  assert.deepEqual(snapshot.questions.map(question => question.questionNumber), Array.from({ length: 120 }, (_, i) => i + 1));
  for (const [index, actual] of snapshot.questions.entries()) {
    const expected = release.questions[index];
    assert.equal(actual.sourcePaperName, 'General Knowledge');
    assert.equal(actual.paper, 'II');
    assert.equal(actual.exam, 'CDS');
    assert.equal(actual.sourceTextHash, expected.sourceTextHash);
    assert.deepEqual(actual.options, expected.options);
    assert.deepEqual(actual.promptLines, expected.promptLines);
    assert.deepEqual(actual.sourceMarking, { positive: 100 / 120, negative: 100 / 360 });
    for (const field of ['answer', 'acceptedAnswers', 'explanation', 'answerHash']) {
      assert.equal(Object.hasOwn(actual, field), false, field);
    }
  }
  assert.deepEqual(snapshot.questions[2].codeColumns, ['A', 'B', 'C', 'D']);
  assert.deepEqual(snapshot.questions[4].boldItalic, ['not']);
  assert.equal(snapshot.questions[115].options.B, '2 and 3 only');
  assert.ok(snapshot.questions[119].promptLines.some(line => line.includes('SM&ID')));

  const questionIds = snapshot.questions.map(question => question.id);
  const pilotIds = new Set(questionIds);
  assert.ok(pyqQuestions.every(question => !pilotIds.has(question.id)));
  for (const letter of ['A', 'B', 'C', 'D']) {
    const grading = await post(grade, {
      questionIds, answers: Object.fromEntries(questionIds.map(id => [id, letter])),
    });
    assert.equal(grading.status, 200);
    const result = await grading.json();
    assert.equal(result.scored, 120);
    assert.equal(result.excluded, 0);
    for (const question of release.questions) {
      const feedback = result.feedback[question.id];
      assert.equal(feedback.correct, question.acceptedAnswers.includes(letter), question.id);
      assert.equal(feedback.correctAnswer, question.answer, question.id);
      assert.equal(feedback.reviewRevision, 1);
    }
  }
});

test('the two preparation layouts contain precisely the published CDS II 2025 memberships', async () => {
  const [{ getPreparationInventory }, { searchPyqs }, { getTrendQuestions }, { POST: snapshots }] = await Promise.all([
    import('../lib/preparation-catalog.ts'), import('../lib/pyq-search.ts'), import('../lib/trends-catalog.ts'),
    import('../app/api/practice-snapshots/route.ts'),
  ]);
  const pilotIds = new Set(release.questions.map(question => question.id));
  const key = (view, leaf, id) => JSON.stringify([view, leaf, id]);
  const prior = process.env.UPSC_PDF_GS_PREVIEW;
  try {
    for (const preview of ['0', '1']) {
      process.env.UPSC_PDF_GS_PREVIEW = preview;
      for (const exam of ['CSE', 'CDS', 'NDA']) {
        const inventory = getPreparationInventory(exam);
        const expected = (thematicRelease?.placements ?? []).filter(row => row.target === exam).flatMap(row => {
          const placement = preview === '1' ? row : row.legacy;
          const published = [placement.primaryLeafId, ...placement.additionalLeafIds].filter(Boolean);
          const visible = new Set(published.map(leaf => inventory.scopeRedirects?.[leaf] ?? leaf));
          return [...visible].map(leaf => key(row.viewId, leaf, row.questionId));
        });
        const actual = inventory.preparationViews.flatMap(view => inventory.nodes
          .filter(node => !node.legacyOnly && node.questionIdsByExam && view.subjectIds.includes(node.subjectId))
          .flatMap(node => {
            for (const exam of ['CSE', 'CAPF', 'NDA']) assert.ok(node.questionIdsByExam[exam].every(id => !pilotIds.has(id)));
            return node.questionIdsByExam.CDS.filter(id => pilotIds.has(id)).map(id => key(view.id, node.id, id));
          }));
        assert.deepEqual(actual.sort(), expected.sort(), `${exam}, PDF mode ${preview}`);
      }
      if (!thematicRelease) continue;

      const question = release.questions.find(question => question.questionNumber === 63);
      const search = searchPyqs('Neel Darpan', { exam: 'CDS' }).results.find(result => result.id === question.id);
      const native = thematicRelease.placements.find(row => row.target === 'CDS' && row.viewId === 'cds-gk' && row.questionId === question.id);
      const publishedScopeId = preview === '1' ? native.primaryLeafId : native.legacy.primaryLeafId;
      const data = getPreparationInventory('CDS');
      const scopeId = data.scopeRedirects?.[publishedScopeId] ?? publishedScopeId;
      assert.equal(search.syllabus.scopeId, scopeId);
      assert.equal(search.syllabus.view, 'cds-gk');
      const response = await snapshots(new Request('http://localhost/', { method: 'POST', body: JSON.stringify({
        version: 6, preparationExam: 'CDS', viewId: 'cds-gk', taxonomyVersion: data.taxonomyVersion,
        sources: ['CDS'], years: [2025], topicQuotas: [{ scopeId, count: 1 }], order: 'newest',
      }) }));
      assert.equal(response.status, 201);
      const selected = (await response.json()).questions;
      assert.deepEqual(selected.map(row => row.id), [question.id]);
      assert.equal(selected[0].subtopic, search.syllabus.subtopic);
      assert.equal(selected[0].sourceTextHash, question.sourceTextHash);
      assert.deepEqual(selected[0].options, question.options);
      const trends = getTrendQuestions().filter(row => row.exam === 'CDS' && row.year === 2025 && row.term === 'II' && row.paper === 'General Knowledge');
      assert.equal(trends.reduce((sum, row) => sum + row.count, 0), 120);
      assert.ok(trends.some(row => row.taxonomyId === scopeId && row.subtopic === search.syllabus.subtopic));
    }
  } finally {
    if (prior === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = prior;
  }
});
