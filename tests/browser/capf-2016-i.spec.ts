import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2016-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; acceptedAnswers: string[] }[] };

test('CAPF 2016 shows the archived final key, all original numbers and unscored Q92 and Q108', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2016-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('123 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(55).getByRole('table')).toContainText('Batch III');
  for (const index of [14, 15, 50, 57, 59]) await expect(source.nth(index).getByRole('img')).toBeVisible();
  for (const index of [91, 107]) await expect(source.nth(index)).toContainText('Dropped by UPSC · No marks');
  await expect(source.nth(0).getByRole('img')).toHaveCount(4);
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const q of release.questions) expect(key.get(q.questionNumber)).toBe(q.acceptedAnswers.join(' / ') || 'Dropped');
  await print.pdf({ path: testInfo.outputPath('capf-2016-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 92,/ }).click();
  await expect(page.locator('.practice-question')).toContainText('Dropped by UPSC');
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / })).toHaveAttribute('aria-pressed','true');
  await palette.getByRole('button', { name: /^Question 15,/ }).click();
  await expect(page.locator('.practice-question').getByRole('img', { name: /Weighted network/ })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.practice-question').getByRole('img', { name: /Weighted network/ })).toBeVisible();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('123 scored questions');
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('0 / 246');
  await expect(page.getByRole('table', { name: 'Answer sheet' })).toContainText('Dropped by UPSC');
  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('button', { name: 'Change preparation selection' })).toBeEnabled();
  await page.getByRole('button', { name: 'All years' }).click();
  await expect(page.getByRole('link', { name: '2016', exact: true })).toHaveAttribute('href', '/papers/capf-2016-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(10)).toHaveText('123 / 125');
  const counts = await page.locator('.trends-table .trend-component-row').evaluateAll(rows =>
    rows.map(row => Number(row.querySelectorAll('td')[10]?.textContent) || 0)
  );
  expect(counts.reduce((total, count) => total + count, 0)).toBe(123);
});

test.describe('CAPF 2016 questions in phone-sized NDA Mathematics practice', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('finds the CAPF two-box problem in Sample spaces and events', async ({ page }) => {
    const query = new URLSearchParams({ q: 'Box I contains one white card', exam: 'CAPF' });
    await page.goto('/?' + query);
    const card = page.locator('.pyq-search-card').filter({ hasText: 'CAPF 2016 · I · Q57' });
    await expect(card).toBeVisible();
    const more = card.getByText('More syllabus locations', { exact: true });
    if (await more.count()) await more.click();
    const nda = card.locator('a[href*="view=nda-maths"]');
    await expect(nda).toBeVisible();
    await nda.click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Sample spaces and events');

    const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
    for (const exam of ['CAPF', 'CSE', 'CDS', 'NDA']) {
      const source = sources.getByRole('button', { name: new RegExp(`^${exam},`) });
      if (exam === 'CAPF') await expect(source).toBeEnabled();
      if (await source.isEnabled() && (await source.getAttribute('aria-pressed') === 'true') !== (exam === 'CAPF')) {
        await source.click();
      }
    }

    await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
    await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Finalise test' });
    await dialog.getByRole('button', { name: 'All', exact: true }).click();
    const created = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const { id, questions, recipe, taxonomyVersion, classificationRevision } = await response.json();
    expect(taxonomyVersion).toEqual(expect.any(String));
    expect(taxonomyVersion).toBe(recipe.taxonomyVersion);
    expect(classificationRevision).toMatch(/^thematic-[a-f0-9]{20}$/);
    expect(questions.every((question: { exam: string }) => question.exam === 'CAPF')).toBe(true);
    const index = questions.findIndex((question: { id: string }) => question.id === 'capf-2016-i-57');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(questions[index]).toMatchObject({
      exam: 'CAPF', year: 2016, questionNumber: 57, subtopic: 'Sample spaces and events',
      classification: { revision: 'capf-2016-i-thematic-v1', scope: 'prelims', tag: 'Static' },
    });
    expect(questions[index]).not.toHaveProperty('answer');
    await expect(page).toHaveURL(/\/practice\//);
    if (index > 0) await page.goto(`/practice/${id}?q=${index}`);
    await expect(page.locator('.practice-question')).toContainText('Box I contains one white card');
  });
});
