import {expect,test} from '@playwright/test';

test('2013 CSAT prints the shared charts and scores Q75–80 without a wrong-answer penalty',async({page,context})=>{
  test.setTimeout(120_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2013-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(number:number)=>print.locator('[data-question-id="cse-2013-csat-'+number+'"]');
  await expect(item(52).getByRole('img')).toBeVisible();
  await expect(item(56).getByRole('img')).toHaveCount(0);
  await expect(item(56)).toContainText('University professor charts: see Question 52.');
  await expect(item(48).getByRole('cell',{name:'224',exact:true})).toBeVisible();
  await expect(item(49).getByRole('cell',{name:'1812',exact:true})).toBeVisible();
  for(const number of [44,45,46,57])await expect(item(number).getByRole('img')).toHaveCount(5);
  await expect(item(75)).toContainText('There is no penalty for wrong answers for these six items.');
  const key=print.locator('.print-answer-key tbody');
  await expect(key.getByText('A / C',{exact:true})).toHaveCount(3);
  await expect(key.getByText('C / D',{exact:true})).toHaveCount(1);
  await expect(key.getByText('B / C',{exact:true})).toHaveCount(2);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2013_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2013_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^A The subject of democracy/}).click();
  await page.getByRole('button',{name:'Question 4, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('presence of an active group of independent directors');
  await page.getByRole('button',{name:'Question 56, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt').getByRole('img')).toBeVisible();
  await page.getByRole('button',{name:'Question 75, not answered',exact:true}).click();
  await choices.getByRole('button',{name:/^B Allot the house/}).click();
  await page.getByRole('button',{name:'Question 76, not answered',exact:true}).click();
  await choices.getByRole('button',{name:/^C Take note of the incident/}).click();
  await page.getByRole('button',{name:'Question 77, not answered',exact:true}).click();
  await choices.getByRole('button',{name:/^D Quickly take the application/}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 77, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200');
  await expect(page.getByText(/CSAT benchmark/)).toHaveCount(0);
  const penalized=page.getByRole('button',{name:'Review question 1',exact:true}).locator('xpath=ancestor::tr');
  const exempt=page.getByRole('button',{name:'Review question 75',exact:true}).locator('xpath=ancestor::tr');
  await expect(penalized.locator('.result-row-marks')).toContainText('0.83');
  await expect(exempt.locator('.result-row-marks')).toHaveText('0');
  await expect(exempt).toContainText('Incorrect');
  await page.getByRole('button',{name:'Review question 75',exact:true}).click();
  await expect(page.locator('.result-question-options .is-correct')).toHaveCount(2);
});

test('2013 CSAT links the complete paper from the catalogue and Trends',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2013, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat',{waitUntil:'domcontentloaded'});
  const allYears=page.getByRole('button',{name:'All years',exact:true});
  await expect(async()=>{
    await allYears.click();
    await expect(allYears).toHaveAttribute('aria-pressed','true',{timeout:700});
  }).toPass({timeout:14_000});
  await expect(page.getByRole('link',{name:'2013',exact:true})).toHaveAttribute('href','/papers/cse-2013-csat');
  await expect(page.getByRole('columnheader',{name:'80 / 80'}).last()).toBeVisible();
});
