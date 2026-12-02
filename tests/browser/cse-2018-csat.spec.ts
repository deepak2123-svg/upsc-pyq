import {expect,test} from '@playwright/test';

test('2018 CSAT preserves chart context and image choices through practice and the PDF',async({page,context})=>{
  test.setTimeout(120_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2018-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(number:number)=>print.locator('[data-question-id="cse-2018-csat-'+number+'"]');
  await expect(item(11).getByRole('img',{name:/Grouped bars showing/})).toBeVisible();
  await expect(item(12)).toContainText('Steel-import chart: see Question 11.');
  await expect(item(12).getByRole('img')).toHaveCount(0);
  await expect(item(74).getByRole('cell',{name:'47·84',exact:true})).toBeVisible();
  await expect(item(75)).toContainText('State income, growth and Tele-density: see Question 74.');
  for(const n of [66,70])await expect(item(n).locator('img.practice-option-image')).toHaveCount(4);
  await expect(print.locator('.print-question img')).toHaveCount(23);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2018_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2018_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();

  await timer.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:'A 18',exact:true}).click();
  await page.getByRole('button',{name:'Question 12, not answered',exact:true}).click();
  await expect(page.getByRole('img',{name:/Grouped bars showing/})).toBeVisible();
  await page.getByRole('button',{name:'Question 66, not answered',exact:true}).click();
  await choices.getByRole('button',{name:/^A Straight line/}).click();
  await page.getByRole('button',{name:'Question 70, not answered',exact:true}).click();
  await choices.getByRole('button',{name:/^B Square in top sector/}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 70, answered',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Question 75, not answered',exact:true}).click();
  await expect(page.getByRole('cell',{name:'47·84',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200',{timeout:30_000});
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 70',exact:true}).click();
  await expect(page.locator('.result-question-options img')).toHaveCount(4);
});

test('2018 CSAT connects Papers, Trends, subcategories and the official source',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2018, 80 questions/}).click();
  await expect(page.getByRole('complementary',{name:'Selected paper'}).locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByRole('link',{name:'2018',exact:true})).toHaveAttribute('href','/papers/cse-2018-csat');
  await page.goto('/?q=2018%20fit%20the%20question%20mark');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2018 · GS-II · Q66'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/cubes-and-spatial-reasoning.*view=cse-csat/);
  await expect(question.locator('.practice-option-image')).toHaveCount(4);
  await question.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 33'})).toHaveAttribute('href',/QP-CSP-18-GS-II-C\.pdf#page=33$/);
  await expect(page.locator('.pyq-options .practice-option-image')).toHaveCount(4);
});
