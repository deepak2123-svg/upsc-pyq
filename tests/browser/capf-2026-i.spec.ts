import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2026-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; answer: string }[] };

test('CAPF 2026 keeps all printed questions in practice, marks and PDF', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers');
  await page.getByRole('button', { name: 'CAPF · Paper I 2026, 125 questions, not selected' }).click();
  await expect(page.locator('.paper-cart-items')).toContainText('UPSC dropped Q41.');

  await page.goto('/papers/capf-2026-i');
  await expect(page.getByText('124 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const printed = print.locator('.print-question');
  await expect(printed).toHaveCount(125);
  await expect(printed.nth(40)).toContainText('Dropped by UPSC · No marks');
  await expect(printed.nth(67).getByRole('img')).toBeVisible();
  await expect(printed.nth(69).getByRole('table')).toContainText('Between R and S');
  const cleanText = (value: string) => value.replace(/\s+/g, ' ').trim();
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent ?? '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    })
  );
  const renderedKey = new Map(entries.map(([n, key]) => [Number(n), cleanText(key)]));
  expect(renderedKey.size).toBe(125);
  for (const question of release.questions) {
    const rendered = renderedKey.get(question.questionNumber) ?? '';
    if (question.questionNumber === 41) expect(rendered).toMatch(/Dropped/i);
    else expect(rendered).toMatch(new RegExp('^' + question.answer + '[\\s†]*$'));
  }
  await print.pdf({ path: testInfo.outputPath('capf-2026-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const question = page.locator('.practice-question');
  const navigate = (n: number) => page.getByRole('button', { name: new RegExp('^Question ' + n + ',') }).click();
  const options = page.getByRole('group', { name: 'Answer options' });
  await options.getByRole('button', { name: /^D / }).click();
  await page.getByRole('button', { name: /Save & next/ }).click();
  await options.getByRole('button', { name: /^A / }).click();
  await navigate(41);
  await expect(question).toContainText('Dropped by UPSC');
  await options.getByRole('button', { name: /^A / }).click();
  await page.reload();
  await expect(options.getByRole('button', { name: /^A / })).toHaveAttribute('aria-pressed', 'true');
  await navigate(68);
  await expect(question.getByRole('img')).toBeVisible();
  await navigate(70);
  await expect(question.getByRole('table')).toContainText('Between P and Q');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(question.getByRole('table')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('124 scored questions');
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.getByText('1 question excluded from score.', { exact: false })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Answer sheet' })).toContainText('Dropped by UPSC');
  await expect(page.locator('.result-final-score strong')).toHaveText('1.33 / 248');
  await page.getByRole('button', { name: 'Review question 70' }).click();
  await expect(page.locator('.result-answer-detail-row').getByRole('table')).toContainText('Between R and S');

  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('heading', { name: 'CAPF · Paper I' })).toBeVisible();
  await expect(page.getByRole('link', { name: '2026' })).toHaveAttribute('href', '/papers/capf-2026-i');
  const coverageHeaders = page.locator('.trends-table thead tr').nth(1).getByRole('columnheader');
  await expect(coverageHeaders.nth(0)).toHaveText('124 / 125');
  await expect(coverageHeaders.nth(2)).toHaveText('25 / 125');
  await expect(page.getByRole('rowheader', { name: /General Mental Ability/ })).toContainText('General Mental Ability');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'CAPF · Paper I' })).toBeVisible();
});
