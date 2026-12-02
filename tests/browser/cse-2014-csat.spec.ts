import {expect,test} from '@playwright/test';

const exclusion='Q70, Q71, Q72, Q73, Q74, Q75 · Excluded from scoring under the 2014 examination rules.';

test('2014 CSAT scores out of 185 with the two accepted sets and exports the original graph and tables',async({page,context})=>{
  test.setTimeout(120_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2014-csat');
  await expect(page.getByText(/74 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText(exclusion,{exact:true})).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(74,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(n:number)=>print.locator('[data-question-id="cse-2014-csat-'+n+'"]');
  await expect(item(34).getByRole('img')).toBeVisible();
  await expect(item(37).getByRole('img')).toHaveCount(0);
  await expect(item(37)).toContainText('Fruit-sellers’ average profit: see Question 34.');
  await expect(item(38).getByRole('cell',{name:'Sanskrit',exact:true})).toBeVisible();
  await expect(item(41).getByRole('cell',{name:'1345',exact:true})).toBeVisible();
  for(const n of [39,40,43,45])await expect(item(n).getByRole('img')).toHaveCount(5);
  await expect(item(44).getByRole('img')).toHaveCount(1);
  for(const n of [70,71,72,73,74,75]){
    await expect(item(n)).toHaveCount(0);
    await expect(print.locator('.print-answer-key').getByText(new RegExp('Q'+n+' · Excluded from scoring'))).toBeVisible();
  }
  const key=print.locator('.print-answer-key tbody');
  await expect(key.getByText('B / C',{exact:true})).toBeVisible();
  await expect(key.getByText('B / D',{exact:true})).toBeVisible();
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2014_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2014_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button',{name:'Start 74-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^A applauding/}).click();
  await page.getByRole('button',{name:'Question 6, not answered',exact:true}).click();
  await choices.getByRole('button',{name:'C 8',exact:true}).click();
  await page.getByRole('button',{name:'Question 37, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt').getByRole('img')).toBeVisible();
  await page.getByRole('button',{name:'Question 42, not answered',exact:true}).click();
  await choices.getByRole('button',{name:'D 8',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 42, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 185');
  await expect(page.getByText(/CSAT benchmark/)).toHaveCount(0);
  await expect(page.getByText('Source Q70 · Excluded from scoring under the 2014 examination rules')).toBeVisible();
  await page.getByRole('button',{name:'Review question 42',exact:true}).click();
  await expect(page.locator('.result-question-prompt').getByRole('cell',{name:'X',exact:true})).toBeVisible();
});

test('2014 CSAT links the 74-question paper from the catalogue and Trends',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2014, 74 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 74 MCQs',exclusion]);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat',{waitUntil:'domcontentloaded'});
  const allYears=page.getByRole('button',{name:'All years',exact:true});
  await expect(async()=>{
    await allYears.click();
    await expect(allYears).toHaveAttribute('aria-pressed','true',{timeout:700});
  }).toPass({timeout:14_000});
  await expect(page.getByRole('link',{name:'2014',exact:true})).toHaveAttribute('href','/papers/cse-2014-csat');
  await expect(page.getByRole('columnheader',{name:'74 / 80'})).toBeVisible();
});
