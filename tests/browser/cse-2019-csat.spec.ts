import {expect,test} from '@playwright/test';

test('2019 CSAT keeps passage, ranking and comparison context in practice and export',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2019-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(number:number)=>print.locator('[data-question-id="cse-2019-csat-'+number+'"]');
  await expect(item(2)).toContainText('Passage – 1: see Question 1.');
  await expect(item(54)).toContainText('c_accaa_aa_bc_b');
  await expect(item(74)).toContainText('10#5@1$5');
  await expect(item(76)).toContainText('Six students A, B, C, D, E and F');
  await expect(item(78)).toContainText('Shared information for Q76–78: see Question 76.');
  await expect(item(79)).toContainText('Twice the weight of Rohan');
  await expect(item(80)).toContainText('Shared statements for Q79–80: see Question 79.');
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2019_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2019_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();

  await timer.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^D /}).click();
  await page.getByRole('button',{name:'Question 76, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Either C or F scores the highest.');
  await choices.getByRole('button',{name:'C Fifth',exact:true}).click();
  await page.getByRole('button',{name:'Question 80, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Twice the weight of Sohan');
  await choices.getByRole('button',{name:'A Weight of Mohan is least',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 80, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 80',exact:true}).click();
  await expect(page.getByText(/Twice the weight of Rohan/)).toBeVisible();
});

test('2019 CSAT connects the paper, Trends, reasoning subcategory and source',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2019, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByRole('link',{name:'2019',exact:true})).toHaveAttribute('href','/papers/cse-2019-csat');
  await page.goto('/?q=2019%20position%20of%20B');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2019 · GS-II · Q76'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/arrangements-and-puzzles.*view=cse-csat/);
  await question.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 43'})).toHaveAttribute('href',/general-studies-paper-ii-13\.pdf\?download=1#page=43$/);
});
