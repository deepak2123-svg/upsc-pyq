import { expect, test } from '@playwright/test';

test('the complete 2025 GS paper keeps original numbering, table cells and final scoring', async ({page,context}) => {
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2025-gs-i');
  await expect(page.getByText(/100 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Official UPSC final key · Series A')).toBeVisible();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(100);
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(50);
  const question = print.locator('[data-question-id="cse-2025-gs-i-3"]');
  await expect(question.getByRole('columnheader')).toHaveText(['','Organization','Some of its functions','It works under']);
  await expect(question.getByRole('cell',{name:'III.',exact:true})).toBeVisible();
  await expect(print.locator('[data-question-id="cse-2025-gs-i-7"] .paper-statement b')).toHaveText(['Statement I:','Statement II:','Statement III:']);
  await expect(print.locator('[data-question-id="cse-2025-gs-i-23"]')).toContainText('Lake Tonlé Sap');
  await expect(print.locator('[data-question-id="cds-2025-2025-55"]')).toContainText('The Directive Principles of the State Policy');
  await expect(print.locator('[data-question-id="cse-2025-gs-i-70"]')).toContainText('three lakhs skilled manpower');
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await print.pdf({path:'tmp/cse-2025-gs-i/practice.pdf',format:'A4',printBackground:true});
  await print.close();

  await page.getByRole('button',{name:'Start 100-question test →'}).click();
  await page.getByRole('button',{name:'Question 3, not answered',exact:true}).click();
  await expect(page.getByRole('table',{name:'Question table'})).toBeVisible();
  await page.getByRole('group',{name:'Answer options'}).getByRole('button',{name:/Only one/}).click();
  await page.getByRole('button',{name:'Question 62, not answered',exact:true}).click();
  await expect(page.getByRole('group',{name:'Answer options'}).getByRole('button',{name:/Central Asia via China/})).toBeVisible();
  await page.getByRole('button',{name:'Question 55, not answered',exact:true}).click();
  await expect(page.getByRole('table',{name:'Question table'})).toContainText('Valuing and preserving of the rich heritage');
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 3, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('2 / 200');
  await page.getByRole('button',{name:'Review question 3',exact:true}).click();
  await expect(page.getByRole('table',{name:'Question table'}).getByRole('columnheader')).toHaveCount(4);
});

test('Papers and Trends show complete 2025 GS coverage', async ({page}) => {
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2025, 100 questions/}).click();
  const cart = page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-gs');
  const table=page.getByRole('region',{name:'Detailed question counts'}).getByRole('table');
  const year=table.getByRole('link',{name:'2025',exact:true});
  await expect(year).toHaveAttribute('href','/papers/cse-2025-gs-i');
  const yearIndex=await year.evaluate(link=>link.closest('th')!.cellIndex-1);
  await expect(table.locator('thead tr').nth(1).getByRole('columnheader').nth(yearIndex)).toHaveText('100 / 100');
});
