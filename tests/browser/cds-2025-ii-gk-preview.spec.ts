import { expect, test } from '@playwright/test';
import release from '../../content/staging/cds-2025-ii-gk-official-paper.json' with { type: 'json' };

test.skip(process.env.UPSC_CDS_GK_PILOT_PREVIEW !== '1', 'Requires the opt-in CDS GK source preview.');

test('the source paper launches from the bank and keeps its mobile answers and marks on reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/papers');
  await page.getByRole('button', { name: 'CDS II · General Knowledge 2025, 120 questions, not selected' }).click();
  await page.getByRole('link', { name: 'Timing, PDF and source' }).click();
  await expect(page).toHaveURL('/papers/cds-2025-ii-gk');
  await expect(page.getByRole('heading', { name: 'CDS II 2025 · General Knowledge' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('checkbox', { name: 'Use the 120-minute General Knowledge time limit' }).check();
  const created = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Start 120-question test →' }).click();
  const snapshot = await (await created).json();
  expect(snapshot.recipe.durationMinutes).toBe(120);
  expect(snapshot.questions.map((question: { id: string }) => question.id)).toEqual(release.questions.map(question => question.id));

  const options = page.getByRole('group', { name: 'Answer options' });
  const firstAnswer = options.getByRole('button', { name: new RegExp('^' + release.questions[0].answer + '\\b') });
  await firstAnswer.click();
  await expect(firstAnswer).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(firstAnswer).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  const palette = page.getByRole('dialog', { name: 'Questions' });
  await palette.getByRole('button', { name: 'Question 3, not answered' }).click();
  await expect(palette).toHaveCount(0);
  await expect(page.locator('.paper-code-columns')).toHaveText('Code columns A B C D');
  const wrongAnswer = Object.keys(release.questions[2].options).find(letter => letter !== release.questions[2].answer);
  await options.getByRole('button', { name: new RegExp('^' + wrongAnswer + '\\b') }).click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and view results', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Result sheet' })).toBeVisible();
  await expect(page.locator('.result-final-score')).toContainText('0.56 / 100');
  await page.reload();
  await expect(page.locator('.result-final-score')).toContainText('0.56 / 100');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('the complete PDF preserves all source questions, matching tables, emphasis and final answers', async ({ page, context }, testInfo) => {
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cds-2025-ii-gk');
  await page.getByText('Source and answer evidence', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Original UPSC booklet' })).toHaveAttribute('href', release.source.questionPaperUrl);
  await expect(page.getByRole('link', { name: 'Official final answer key' })).toHaveAttribute('href', release.evidence.url);
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper', exact: true }).click();
  const paper = await popup;
  await expect(paper.getByRole('button', { name: 'Print / Save as PDF', exact: true })).toBeEnabled();
  const questions = paper.locator('.print-question');
  await expect(questions).toHaveCount(120);
  expect(await questions.evaluateAll(items => items.map(item => item.getAttribute('data-question-id'))))
    .toEqual(release.questions.map(question => question.id));
  for (const number of [3, 52, 90, 109]) {
    await expect(questions.nth(number - 1).locator('.matching-list-table tbody tr')).toHaveCount(4);
    await expect(questions.nth(number - 1).locator('.paper-code-columns')).toHaveText('Code columns A B C D');
  }
  for (const number of [57, 97]) {
    await expect(questions.nth(number - 1).locator('.paired-row-table tbody tr')).toHaveCount(4);
  }
  for (const number of [4, 22, 25, 33, 34, 35, 36, 37, 40, 41, 113]) {
    const question = questions.nth(number - 1);
    expect(await question.locator('math').count()).toBeGreaterThan(0);
    await expect(question).not.toContainText('$');
    await expect(question.locator('.katex-error')).toHaveCount(0);
  }
  for (const number of [4, 113]) await expect(questions.nth(number - 1).locator('msup')).toHaveCount(1);
  await expect(questions.nth(21).locator('mfrac')).toHaveCount(3);
  for (const [index, question] of release.questions.entries()) {
    if (question.printedEmphasis?.some(item => item.style === 'bold-italic')) {
      await expect(questions.nth(index).locator('strong em')).toHaveText('not');
    }
  }
  await expect(questions.nth(115).locator('[data-option-key="B"]')).toHaveText('B.2 and 3 only');
  await expect(questions.nth(119)).toContainText('SM&ID');

  const answerRows = await paper.locator('.print-answer-key tbody tr').evaluateAll(rows => rows.map(row =>
    Array.from(row.querySelectorAll('td')).map(cell => cell.textContent)));
  const answers = answerRows.map(row => row[1]).concat(answerRows.map(row => row[4]));
  expect(answers).toEqual(release.questions.map(question => question.answer));
  await paper.pdf({ path: testInfo.outputPath('cds-2025-ii-gk.pdf'), format: 'A4', printBackground: true });
});
