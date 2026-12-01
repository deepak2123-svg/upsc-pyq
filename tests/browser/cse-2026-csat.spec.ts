import { expect, test } from '@playwright/test';

test('2026 CSAT launches, restores answers, scores and prints the complete Series A paper', async ({page, context}) => {
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2026-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80);
  await expect(print.locator('[data-question-id="cse-2026-csat-1"]')).toContainText('Directions for the following 5 (five) items');
  await expect(print.locator('[data-question-id="cse-2026-csat-5"]')).toContainText('Shared directions: see Question 1.');
  await expect(print.locator('[data-question-id="cse-2026-csat-6"]')).toContainText('creations to behold');
  await expect(print.locator('[data-question-id="cse-2026-csat-7"]')).toContainText('Passage: see Question 6.');
  await expect(print.locator('[data-question-id="cse-2026-csat-70"]').getByRole('columnheader')).toHaveCount(4);
  await expect(print.locator('[data-question-id="cse-2026-csat-73"] .print-option-list .katex')).toHaveCount(4);
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(40);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await print.emulateMedia({media:'print'});
  const printedStatement = print.locator('[data-question-id="cse-2026-csat-1"] .paper-statement').first();
  const markerBounds = (await printedStatement.locator('b').boundingBox())!;
  const textBounds = (await printedStatement.locator('span').first().boundingBox())!;
  expect(markerBounds.x + markerBounds.width).toBeLessThan(textBounds.x);
  await print.pdf({path:'tmp/cse-2026-csat/practice.pdf',format:'A4',printBackground:true});
  await print.close();

  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices = page.getByRole('group',{name:'Answer options'});
  await expect(choices.getByRole('button')).toHaveCount(4);
  await choices.getByRole('button',{name:/one of these statements alone/}).click();
  await page.getByRole('button',{name:'Question 5, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Directions for the following 5 (five) items');
  await page.getByRole('button',{name:'Question 7, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText(/Kalagram.+creations to behold/);
  await choices.getByRole('button',{name:/Stepping into Kalagram/}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 7, answered',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Question 70, not answered',exact:true}).click();
  await expect(page.getByRole('table',{name:'Question table'}).getByRole('columnheader')).toHaveCount(4);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.67 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 7',exact:true}).click();
  await expect(page.locator('.result-question-prompt')).toContainText('creations to behold');
});

test('Papers and Trends expose independent CSAT coverage and topic links', async ({page}) => {
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2026, 80 questions/}).click();
  const cart = page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByRole('columnheader',{name:'80 / 80',exact:true}).last()).toBeVisible();
  await expect(page.getByText(/\d+ questions · 6 components/)).toBeVisible();
  await expect(page.getByRole('link',{name:'2026',exact:true})).toHaveAttribute('href','/papers/cse-2026-csat');
  await page.getByRole('button',{name:/Comprehension and Communication/}).click();
  await expect(page.getByRole('link',{name:'Reading comprehension'})).toHaveAttribute('href',/view=cse-csat.*reading-comprehension/);
});
