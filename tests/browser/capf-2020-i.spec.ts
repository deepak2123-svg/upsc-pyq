import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2020-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; answer: string }[] };

test('CAPF 2020 preserves all scored questions and the original number-wheel figure', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2020-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('125 scored / 125 printed', { exact: false })).toBeVisible();

  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(83).getByRole('table')).toContainText('Shifting Cultivation');
  await expect(source.nth(122).getByRole('img')).toBeVisible();
  expect(await source.nth(122).getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(150);
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const question of release.questions) expect(key.get(question.questionNumber)).toBe(question.answer);
  await print.pdf({ path: testInfo.outputPath('capf-2020-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 123,/ }).click();
  const prompt = page.locator('.practice-question');
  const image = prompt.getByRole('img', { name: /Eight sectors/ });
  await expect(image).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(image).toBeVisible();
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^A / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^A / })).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('2 / 250');
  await page.getByRole('button', { name: 'Review question 123' }).click();
  await expect(page.locator('.result-answer-detail-row').getByRole('img', { name: /Eight sectors/ })).toBeVisible();

  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('link', { name: '2020', exact: true })).toHaveAttribute('href', '/papers/capf-2020-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(6)).toHaveText('125 / 125');
});
