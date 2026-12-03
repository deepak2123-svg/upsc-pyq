import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2025-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; answer: string }[] };

test('CAPF 2025 shows the final key, all original numbers and unscored Q98', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2025-i');
  await expect(page.getByText('Official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('124 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(10).getByRole('table')).toContainText('Income Elasticity');
  await expect(source.nth(29).getByRole('table')).toContainText('Key Recommendation');
  await expect(source.nth(97)).toContainText('Dropped by UPSC · No marks');
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const q of release.questions) expect(key.get(q.questionNumber)).toBe(q.answer || 'Dropped');
  await print.pdf({ path: testInfo.outputPath('capf-2025-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 98,/ }).click();
  await expect(page.locator('.practice-question')).toContainText('Dropped by UPSC');
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / })).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('124 scored questions');
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('0 / 248');
  await expect(page.getByRole('table', { name: 'Answer sheet' })).toContainText('Dropped by UPSC');
  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('link', { name: '2025', exact: true })).toHaveAttribute('href', '/papers/capf-2025-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(1)).toHaveText('124 / 125');
});
