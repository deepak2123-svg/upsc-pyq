import {expect,test} from '@playwright/test';

test('2013 GS supports the original matching tables, source numbering and scoring',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2013-gs-i');
  await expect(page.getByText(/100 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(100,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  for(const item of ['Nokrek Biosphere Reserve','Silent Valley National Park','Dongaria Kondh','Odisha'])await expect(print.getByRole('cell',{name:item,exact:true})).toBeVisible();
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'CSE 2013 · GS-I · Q100',exact:true})).toBeVisible();
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2013_GS_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2013_GS_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button',{name:'Start 100-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^A The Lok Sabha may still proceed/,exact:true}).click();
  await page.getByRole('button',{name:'Question 73, not answered',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Dongaria Kondh',exact:true})).toBeVisible();
  await choices.getByRole('button',{name:'A 1 and 3 only',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 73, answered',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Question 27, not answered',exact:true}).click();
  await expect(page.getByText('CSE · GS-I · 2013 · Q27',{exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4 / 200',{timeout:30_000});
  await page.getByRole('button',{name:'Review question 73',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Dongaria Kondh',exact:true})).toBeVisible();
});

test('2013 GS is linked from Papers, Trends, the syllabus and its source booklet',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2013, 100 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-gs');
  const allYears=page.getByRole('button',{name:'All years',exact:true});
  await expect(async()=>{
    await allYears.click();
    await expect(allYears).toHaveAttribute('aria-pressed','true',{timeout:700});
  }).toPass({timeout:10_000});
  await expect(page.getByRole('link',{name:'2013',exact:true})).toHaveAttribute('href','/papers/cse-2013-gs-i');
  await expect(page.getByRole('columnheader',{name:'100 / 100'}).last()).toBeVisible();
  await page.goto('/?q=2013%20Dongaria%20Kondh');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2013 · GS-I · Q73'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/}).first()).toHaveAttribute('href',/(?:scheduled-tribes|tribe).*view=cse-gs/);
  await question.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 32'})).toHaveAttribute('href',/gs-1_a\.pdf#page=32$/);
});
