import {expect,test} from '@playwright/test';

test('2022 GS preserves tables, printed notation and the withdrawal in practice and export',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2022-gs-i');
  await expect(page.getByText(/99 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const duration=page.getByLabel(/Use the 120-minute/);
  await duration.check();
  const [print]=await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(100,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const printed=(number:number)=>print.locator('[data-question-id="cse-2022-gs-i-'+number+'"]');
  await expect(printed(44).locator('.katex')).toHaveCount(5);
  await expect(printed(70).getByRole('cell',{name:'Gandhi Sagar',exact:true})).toBeVisible();
  await expect(printed(88).getByRole('columnheader',{name:'Region often mentioned in the news'})).toBeVisible();
  if(process.env.CSE_2022_GS_QA_PDF){
    await expect(print.locator('.print-drop-note')).toHaveCount(1);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(1);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2022_GS_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();

  await duration.uncheck();
  await page.getByRole('button',{name:'Start 100-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:'A Asian Development Bank',exact:true}).click();
  await page.getByRole('button',{name:'Question 44, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt .katex')).toHaveCount(5);
  await page.getByRole('button',{name:'Question 70, not answered',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Gandhi Sagar',exact:true})).toBeVisible();
  await choices.getByRole('button',{name:'C Only three pairs',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 70, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.33 / 198');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(1);
  await page.getByRole('button',{name:'Review question 70',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Gandhi Sagar',exact:true})).toBeVisible();
});

test('2022 GS links the inline withdrawal, Trends and standalone legacy question to the correct source',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2022, 100 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs','UPSC dropped Q61.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-gs');
  await expect(page.getByRole('link',{name:'2022',exact:true})).toHaveAttribute('href','/papers/cse-2022-gs-i');
  await page.goto('/?q=2022%20Cabo%20Delgado');
  const card=page.locator('.pyq-search-card').filter({hasText:'CSE 2022 · GS-I · Q88'});
  await expect(card.getByRole('cell',{name:'Cabo Delgado',exact:true})).toBeVisible();
  await expect(card.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/view=cse-gs/);
  await card.getByRole('link',{name:/^Original source for /}).click();
  await expect(page).toHaveURL(/\/pyqs\/CSE\/2022\/cse-2022-gs-i-88$/);
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 39'})).toHaveAttribute('href',/general-studies-paper-i-7-1\.pdf\?download=1#page=39$/);
});
