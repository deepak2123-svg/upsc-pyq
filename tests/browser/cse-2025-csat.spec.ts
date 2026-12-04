import { expect, test } from '@playwright/test';

test('2025 CSAT launches and prints Series A, retains shared passages and applies the correct marks', async ({page, context}) => {
  test.setTimeout(90_000);
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2025-csat');
  await expect(page.getByText('80 scored / 80 printed', {exact:false})).toBeVisible();
  await expect(page.getByText('Official UPSC final key · Series A')).toBeVisible();
  const useTimeLimit = page.getByLabel(/Use the 120-minute/);
  await useTimeLimit.check();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const printed = (number:number) => print.locator('[data-question-id="cse-2025-csat-'+number+'"]');
  await expect(printed(2)).toContainText('Passage – 1: see Question 1.');
  await expect(printed(3)).toContainText('The history of renewable energy');
  await expect(printed(7).locator('.katex')).toHaveCount(1);
  await expect(printed(10).locator('.print-option-list .katex')).toHaveCount(4);
  await expect(printed(12)).toContainText('Passage – 1: see Question 11.');
  await expect(printed(69)).toContainText('The Question can be answered even without using any of the Statements.');
  await expect(printed(70)).toContainText('The Question cannot be answered even using any of the Statements.');
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(40);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await print.emulateMedia({media:'print'});
  await print.pdf({path:'tmp/cse-2025-csat/practice.pdf',format:'A4',printBackground:true});
  await print.close();

  await useTimeLimit.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices = page.getByRole('group',{name:'Answer options'});
  await expect(choices.getByRole('button')).toHaveCount(4);
  await choices.getByRole('button',{name:/Sustenance of livelihood/}).click();
  await page.getByRole('button',{name:'Question 10, not answered',exact:true}).click();
  await expect(choices.locator('.katex')).toHaveCount(4);
  await choices.getByRole('button').nth(1).click();
  await page.getByRole('button',{name:'Question 12, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Each State in India faces a distinctive set');
  const chosen = choices.getByRole('button',{name:'A I only',exact:true});
  await chosen.click();
  await expect(chosen).toHaveAttribute('aria-pressed','true');
  await expect(chosen).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 12, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 12',exact:true}).click();
  await expect(page.locator('.result-question-prompt')).toContainText('Each State in India faces a distinctive set');
});

test('2025 CSAT coverage appears independently in Papers and Trends', async ({page}) => {
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2025, 80 questions/}).click();
  const cart = page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  expect(await page.getByRole('columnheader',{name:'80 / 80',exact:true}).count()).toBeGreaterThanOrEqual(2);
  const chart = page.getByRole('region',{name:'Annual ranking chart'});
  await expect(chart.getByRole('button',{name:/Basic Numeracy · 2025 · 30 questions/})).toBeVisible();
  await expect(chart.getByRole('button',{name:/Comprehension and Communication · 2025 · 29 questions/})).toBeVisible();
  await expect(page.getByRole('link',{name:'2025',exact:true})).toHaveAttribute('href','/papers/cse-2025-csat');
  await page.getByRole('table').getByRole('button',{name:/Comprehension and Communication/}).click();
  await expect(page.getByRole('link',{name:'Reading comprehension'})).toHaveAttribute('href',/view=cse-csat.*reading-comprehension/);
});
