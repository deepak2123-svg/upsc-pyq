import {expect,test} from '@playwright/test';

test('2015 CSAT scores the paper with Q51 excluded and exports shared context, tables and figures',async({page,context})=>{
  test.setTimeout(120_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2015-csat');
  await expect(page.getByText(/79 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(n:number)=>print.locator('[data-question-id="cse-2015-csat-'+n+'"]');
  await expect(item(8)).toContainText('Passage – 6: see Question 6.');
  await expect(item(10).getByRole('cell',{name:'Monthly consumption (in litres)',exact:true})).toBeVisible();
  await expect(item(12).getByRole('cell',{name:'56',exact:true})).toBeVisible();
  for(const n of [11,14,52,58,59])await expect(item(n).getByRole('img')).toHaveCount(n===11||n===14?5:1);
  await expect(item(73)).toContainText('Ages of six cousins: see Question 72.');
  await expect(print.locator('.print-drop-note')).toHaveCount(1);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(1);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2015_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2015_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();

  await timer.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^A Man seeks control/}).click();
  await page.getByRole('button',{name:'Question 11, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt').getByRole('img')).toBeVisible();
  await expect(choices.getByRole('img')).toHaveCount(4);
  await choices.getByRole('button',{name:'A Figure (a)',exact:true}).click();
  await page.getByRole('button',{name:'Question 73, not answered',exact:true}).click();
  await expect(page.getByText('CSE · GS-II · 2015 · Q73',{exact:true})).toBeVisible();
  await expect(page.locator('.practice-prompt')).toContainText('A, B, C, D, E and F are cousins.');
  await choices.getByRole('button',{name:'C 3',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 73, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 197.5');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(1);
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 11',exact:true}).click();
  await expect(page.locator('.result-question-detail').getByRole('img')).toHaveCount(5);
});

test('2015 CSAT links its paper row, Trends, syllabus and original source',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2015, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs','UPSC dropped Q51.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  const allYears=page.getByRole('button',{name:'All years',exact:true});
  await expect(async()=>{
    await allYears.click();
    await expect(allYears).toHaveAttribute('aria-pressed','true',{timeout:700});
  }).toPass({timeout:10_000});
  await expect(page.getByRole('link',{name:'2015',exact:true})).toHaveAttribute('href','/papers/cse-2015-csat');
  await expect(page.getByRole('columnheader',{name:'79 / 80'}).last()).toBeVisible();
  await page.goto('/?q=2015%20logically%20possible%20orders');
  const found=page.locator('.pyq-search-card').filter({hasText:'CSE 2015 · GS-II · Q73'});
  await expect(found.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/arrangements-and-puzzles.*view=cse-csat/);
  await found.getByRole('link',{name:/^Original source for /}).click();
  await expect(page.getByText(/A, B, C, D, E and F are cousins/).first()).toBeVisible();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 36'})).toHaveAttribute('href',/Paper-II\.pdf#page=36$/);
});
