import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import draft from '../content/staging/cds-2025-i-gk-import-draft.json' with {type: 'json'};

test('CDS I 2025 launches the Series A paper and feeds Trends', async () => {
  Object.assign(globalThis, {React});
  const {default: page} = await import('../app/papers/[slug]/page');
  const {POST: snapshot} = await import('../app/api/practice-snapshots/route');
  const {getTrendQuestions} = await import('../lib/trends-catalog');
  const rendered = await page({params: Promise.resolve({slug: 'cds-2025-i-gk'})});
  const launcher = rendered.props.children[1].props.children.find(
    (child: React.ReactElement<{choices?: unknown[]}>) => Array.isArray(child?.props.choices),
  );
  const [choice] = launcher.props.choices;
  assert.equal(choice.recipe.preparationExam, 'CDS');
  assert.equal(choice.recipe.durationMinutes, 120);
  const response = await snapshot(new Request('http://localhost/api/practice-snapshots', {
    method: 'POST', body: JSON.stringify(choice.recipe),
  }));
  assert.equal(response.status, 201);
  const {questions} = await response.json();
  assert.deepEqual(questions.map((q: {id: string}) => q.id), draft.questions.map(q => q.id));
  const matrix = await snapshot(new Request('http://localhost/api/practice-snapshots', {
    method: 'POST', body: JSON.stringify({version: 5, paperKeys: ['CDS:I:General Knowledge:2025'], count: 'all', order: 'newest', durationMinutes: null}),
  }));
  assert.equal(matrix.status, 201);
  const paperBankQuestions = (await matrix.json()).questions as Array<{id: string}>;
  assert.deepEqual(paperBankQuestions.map(q => q.id), draft.questions.map(q => q.id));
  assert.match(draft.questions[13].sourceText, /places is situated close/);
  const trends = getTrendQuestions().filter(row =>
    row.exam === 'CDS' && row.paper === 'General Knowledge' && row.year === 2025 && row.term === 'I');
  assert.equal(trends.reduce((count, row) => count + row.count, 0), 120);
});
