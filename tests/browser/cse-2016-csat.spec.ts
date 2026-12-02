import {expect, test} from '@playwright/test';

test('2016 CSAT preserves source context, scores a completed paper and exports every question', async ({page, context}) => {
  test.setTimeout(120_000);
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2016-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  const timer = page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', {name: 'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80, {timeout: 35_000});
  await expect(print.getByRole('table', {name: 'Paper summary'})).toContainText('120 min');
  const item = (number: number) => print.locator(`[data-question-id="cse-2016-csat-${number}"]`);
  await expect(item(19)).toContainText('Occupations and relationships: see Question 15.');
  await expect(item(36)).toContainText('Colours and contents of boxes: see Question 34.');
  await expect(item(50)).toContainText('X₁ + X₂ = 40 meters');
  await expect(item(56)).toContainText('Garments and surnames: see Question 54.');
  await expect(item(68)).toContainText('Historically, the biggest challenge to world agriculture');
  await expect(item(71)).toContainText('Passage-5: see Question 68.');
  if (process.env.CSE_2016_CSAT_QA_PDF) {
    await print.emulateMedia({media: 'print'});
    await print.pdf({path: process.env.CSE_2016_CSAT_QA_PDF, format: 'A4', printBackground: true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button', {name: 'Start 80-question test →'}).click();
  const choices = page.getByRole('group', {name: 'Answer options'});
  await choices.getByRole('button', {name: /^A /}).click();
  await page.getByRole('button', {name: 'Question 36, not answered', exact: true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Six boxes A, B, C, D, E and F');
  await choices.getByRole('button', {name: 'C Cannot be determined as data are inadequate', exact: true}).click();
  await page.getByRole('button', {name: 'Question 73, not answered', exact: true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('A cylindrical overhead tank');
  await expect(choices.getByRole('button', {name: 'C 1/4', exact: true})).toBeVisible();
  await choices.getByRole('button', {name: 'A 1/3', exact: true}).click();
  await page.reload();
  await expect(page.getByRole('button', {name: 'Question 73, answered', exact: true})).toBeVisible();
  await page.setViewportSize({width: 390, height: 844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', {name: 'Finish', exact: true}).click();
  await page.getByRole('button', {name: 'Finish and view results', exact: true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200', {timeout: 30_000});
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button', {name: 'Review question 73', exact: true}).click();
  await expect(page.getByText(/A cylindrical overhead tank/)).toBeVisible();
});
