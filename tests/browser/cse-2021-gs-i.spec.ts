import {expect,test} from '@playwright/test';

test('2021 GS keeps the archaeological table and source numbering in practice, results and the exported paper',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2021-gs-i');
  await expect(page.getByText(/99 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(100,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  await expect(print.getByRole('columnheader',{name:'(Historical place)'})).toBeVisible();
  await expect(print.getByRole('cell',{name:'Terracotta art',exact:true})).toBeVisible();
  await expect(print.locator('.print-drop-note')).toHaveCount(1);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(1);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2021_GS_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2021_GS_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();
  await timer.uncheck();
  await page.getByRole('button',{name:'Start 100-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:'C 1 and 3 only',exact:true}).click();
  await page.getByRole('button',{name:'Question 37, not answered',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Terracotta art',exact:true})).toBeVisible();
  await choices.getByRole('button',{name:'A 1 only',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 37, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.33 / 198');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(1);
  await page.getByRole('button',{name:'Review question 37',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Terracotta art',exact:true})).toBeVisible();
});

test('2021 GS connects the source-paper withdrawal and the reviewed syllabus links',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2021, 100 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs','UPSC dropped Q80.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-gs');
  await expect(page.getByRole('link',{name:'2021',exact:true})).toHaveAttribute('href','/papers/cse-2021-gs-i');
  await page.goto('/?q=2021%20Chandraketugarh');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2021 · GS-I · Q37'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/(?:archaeology-and-dating|archaeological-sites-and-crafts).*view=cse-gs/);
  await question.getByRole('link',{name:/^Original source for /}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 19'})).toHaveAttribute('href',/general-studies-paper-i-9-1\.pdf\?download=1#page=19$/);
});
