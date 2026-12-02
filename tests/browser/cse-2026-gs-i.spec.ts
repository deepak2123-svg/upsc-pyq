import { expect, test } from '@playwright/test';

test('verified CSE GS paper launches, saves, scores and exports the source tables', async ({ page, context }) => {
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2026-gs-i');
  await expect(page.getByText(/99 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText(/UPSC dropped Series A Q64/)).toBeVisible();

  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Offline - PDF paper' }).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(100);
  const question98 = print.locator('[data-question-id="cse-2026-gs-i-98"]');
  await expect(question98.getByRole('columnheader')).toHaveCount(4);
  await expect(question98.locator('.print-question-meta strong')).toHaveText('Question 98');
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(50);
  await print.pdf({ path: 'tmp/cse-2026-gs-i/practice.pdf', format: 'A4', printBackground: true });
  await expect(print.locator('.print-drop-note')).toHaveCount(1);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(1);
  await print.close();

  await page.getByRole('button', { name: 'Start 100-question test →' }).click();
  const palette = page.getByRole('button', { name: 'Question 98, not answered', exact: true });
  await palette.click();
  await expect(page.getByRole('table', { name: 'Question table' }).getByRole('columnheader')).toHaveCount(4);
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /2 and 4/ }).click();
  await expect(page.getByRole('button', {name: 'Question 98, answered', exact: true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', {name: 'Question 98, answered', exact: true})).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('table', {name: 'Question table'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', {name:'Finish',exact:true}).click();
  await page.getByRole('button', {name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('2 / 198');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(1);
  await page.getByRole('button', {name:'Review question 98',exact:true}).click();
  await expect(page.getByRole('table', {name:'Question table'}).getByRole('columnheader')).toHaveCount(4);
});

test('the Papers grid and CSE Trends show the verified paper and coverage', async ({page}) => {
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2026, 100 questions/}).click();
  const cart = page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs', 'UPSC dropped Q64.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE');
  const year = page.getByRole('columnheader').filter({has:page.getByRole('link',{name:'2026',exact:true})});
  const column = await year.evaluate(cell => (cell as HTMLTableCellElement).cellIndex);
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(column - 1)).toHaveText('99 / 100');
  await expect(page.getByRole('link',{name:'2026',exact:true})).toHaveAttribute('href','/papers/cse-2026-gs-i');
});
