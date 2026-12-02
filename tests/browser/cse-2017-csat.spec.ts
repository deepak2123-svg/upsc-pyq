import {expect, test} from '@playwright/test';

test('2017 CSAT preserves source context, scores a completed paper and exports every question', async ({page, context}) => {
  test.setTimeout(120_000);
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2017-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  const booklet = 'https://www.upsc.gov.in/uploads/2026/07/general-studies-paper-ii-16.pdf?download=1';
  await page.getByText('Source and answer evidence', {exact: true}).click();
  await expect(page.getByRole('link', {name: 'Original bilingual question paper'})).toHaveAttribute('href', booklet);
  const timer = page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', {name: 'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80, {timeout: 35_000});
  await expect(print.getByRole('table', {name: 'Paper summary'})).toContainText('120 min');
  const item = (number: number) => print.locator(`[data-question-id="cse-2017-csat-${number}"]`);
  await expect(item(10)).toContainText('Party alliance: see Question 9.');
  await expect(item(48)).toContainText('Passage—7: see Question 47.');
  await expect(item(52)).toContainText('Mean < Median < Mode');
  await expect(item(71)).toContainText('Lecturer specializations: see Question 69.');
  await expect(item(76)).toContainText('Eight railway stations');
  await expect(item(78)).toContainText('Railway connections: see Question 76.');
  if (process.env.CSE_2017_CSAT_QA_PDF) {
    await print.emulateMedia({media: 'print'});
    await print.pdf({path: process.env.CSE_2017_CSAT_QA_PDF, format: 'A4', printBackground: true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button', {name: 'Start 80-question test →'}).click();
  const choices = page.getByRole('group', {name: 'Answer options'});
  await choices.getByRole('button', {name: /^A /}).click();
  await page.getByRole('button', {name: 'Question 70, not answered', exact: true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Lecturer D is from Shillong');
  await choices.getByRole('button', {name: 'B Mumbai', exact: true}).click();
  await page.getByRole('button', {name: 'Question 76, not answered', exact: true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Eight railway stations');
  await expect(choices.getByRole('button', {name: 'C D', exact: true})).toBeVisible();
  await choices.getByRole('button', {name: 'B E', exact: true}).click();
  await page.reload();
  await expect(page.getByRole('button', {name: 'Question 76, answered', exact: true})).toBeVisible();
  await page.setViewportSize({width: 390, height: 844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', {name: 'Finish', exact: true}).click();
  await page.getByRole('button', {name: 'Finish and view results', exact: true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200', {timeout: 30_000});
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button', {name: 'Review question 76', exact: true}).click();
  await expect(page.getByText(/Eight railway stations/)).toBeVisible();

  await page.goto('/?q=2017%20Eight%20railway%20stations');
  const question = page.locator('.pyq-search-card').filter({hasText: 'CSE 2017 · GS-II · Q76'});
  await question.getByRole('link', {name: /^Original source for /}).click();
  await expect(page.getByRole('link', {name: /Original question booklet/})).toHaveAttribute('href', new RegExp('/2026/07/general-studies-paper-ii-16\\.pdf\\?download=1#page='));
});
