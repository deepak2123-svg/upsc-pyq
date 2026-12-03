import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2015-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; acceptedAnswers: string[] }[] };

test('CAPF 2015 shows the archived final key, all original numbers and shared source context', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2015-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('125 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(71).getByRole('table')).toContainText('Wages (in Rupees)');
  await expect(source.nth(77).getByRole('table')).toContainText('School / Standard');
  await expect(source.nth(65).getByRole('img')).toHaveCount(5);
  await expect(source.nth(116).getByRole('img')).toHaveCount(5);
  await expect(source.nth(122)).toContainText('irrespective of factuality');
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const q of release.questions) expect(key.get(q.questionNumber)).toBe(q.acceptedAnswers.join(' / ') || 'Dropped');
  await print.pdf({ path: testInfo.outputPath('capf-2015-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 73,/ }).click();
  await expect(page.locator('.practice-question').getByRole('table')).toContainText('Wages (in Rupees)');
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / })).toHaveAttribute('aria-pressed','true');
  await palette.getByRole('button', { name: /^Question 79,/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.practice-question').getByRole('table')).toContainText('School / Standard');
  await page.setViewportSize({ width: 1600, height: 1000 });
  await palette.getByRole('button', { name: /^Question 125,/ }).click();
  await expect(page.locator('.practice-question')).toContainText('irrespective of factuality');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('2 / 250');
  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('button', { name: 'Change preparation selection' })).toBeEnabled();
  await page.getByRole('button', { name: 'All years' }).click();
  await expect(page.getByRole('link', { name: '2015', exact: true })).toHaveAttribute('href', '/papers/capf-2015-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(11)).toHaveText('125 / 125');
  const counts = await page.locator('.trends-table .trend-component-row').evaluateAll(rows =>
    rows.map(row => Number(row.querySelectorAll('td')[11]?.textContent) || 0)
  );
  expect(counts.reduce((total, count) => total + count, 0)).toBe(125);
});
