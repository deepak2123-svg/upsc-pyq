import {expect,test} from '@playwright/test';

test('2021 CSAT preserves all three grids, its shared passage and the two accepted answers',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2021-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(number:number)=>print.locator('[data-question-id="cse-2021-csat-'+number+'"]');
  await expect(item(27).getByRole('columnheader')).toHaveCount(0);
  await expect(item(27).getByRole('cell',{name:'13C',exact:true})).toBeVisible();
  await expect(item(28).getByRole('cell',{name:'236·25',exact:true})).toBeVisible();
  await expect(item(45).getByRole('columnheader')).toHaveCount(5);
  await expect(item(43).locator('strong em')).toHaveText('best reflects the most logical, rational and practical suggestion implied');
  await expect(item(73)).toContainText('Passage – 2: see Question 72.');
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'C / D',exact:true})).toBeVisible();
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2021_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2021_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^A /}).click();
  await page.getByRole('button',{name:'Question 39, not answered',exact:true}).click();
  await choices.getByRole('button',{name:/^D Neither Statement/}).click();
  await page.getByRole('button',{name:'Question 45, not answered',exact:true}).click();
  await expect(page.getByRole('columnheader',{name:'Balls faced in the Second Innings'})).toBeVisible();
  await choices.getByRole('button',{name:'A A',exact:true}).click();
  await page.getByRole('button',{name:'Question 73, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('semantic lies');
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 39, answered',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Question 45, answered',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('0.83 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await expect(page.getByTestId('answer-sheet').getByRole('cell',{name:'C / D',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Review question 45',exact:true}).click();
  await expect(page.getByRole('columnheader',{name:'Balls faced in the Second Innings'})).toBeVisible();
});

test('2021 CSAT has its own Papers selection, Trends column and syllabus source links',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2021, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByText(/questions · 6 components/)).toBeVisible();
  await expect(page.getByRole('link',{name:'2021',exact:true})).toHaveAttribute('href','/papers/cse-2021-csat');
  await page.goto('/?q=2021%20fastest%20run%20scorer');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2021 · GS-II · Q45'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/tables.*view=cse-csat/);
  await question.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 31'})).toHaveAttribute('href',/general-studies-paper-ii-9-1\.pdf\?download=1#page=31$/);
});
