import {expect,test} from '@playwright/test';

test('2020 GS supports the original matching tables, numbered gaps and scoring',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2020-gs-i');
  await expect(page.getByText(/98 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(98,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  for(const item of ['Talanoa Dialogue','Caspian Sea','Sthanesvara'])await expect(print.getByRole('cell',{name:item,exact:true})).toBeVisible();
  for(const n of [27,52])await expect(print.locator('.print-answer-key').getByText(new RegExp('Q'+n+' · Dropped'))).toBeVisible();
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2020_GS_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2020_GS_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();
  await timer.uncheck();

  await page.getByRole('button',{name:'Start 98-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:'A 1 and 4 only',exact:true}).click();
  await page.getByRole('button',{name:'Question 10, not answered',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Talanoa Dialogue',exact:true})).toBeVisible();
  await choices.getByRole('button',{name:'C 1 and 3 only',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 10, answered',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Question 27, not answered',exact:true}).click();
  await expect(page.getByText('CSE · GS-I · 2020 · Q28',{exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.33 / 196');
  await expect(page.getByText('Source Q27 · Dropped in the UPSC final key')).toBeVisible();
  await expect(page.getByText('Source Q52 · Dropped in the UPSC final key')).toBeVisible();
  await page.getByRole('button',{name:'Review question 10',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Talanoa Dialogue',exact:true})).toBeVisible();
});

test('2020 GS is linked from Papers, Trends, the syllabus and its source booklet',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2020, 98 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 98 MCQs','UPSC dropped Q27, Q52.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-gs');
  await expect(page.getByRole('link',{name:'2020',exact:true})).toHaveAttribute('href','/papers/cse-2020-gs-i');
  await expect(page.getByRole('columnheader',{name:'98 / 100'})).toBeVisible();
  await page.goto('/?q=2020%20Talanoa%20Dialogue');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2020 · GS-I · Q10'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/}).first()).toHaveAttribute('href',/agreements-and-initiatives-by-mandate.*view=cse-gs/);
  await question.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 5'})).toHaveAttribute('href',/general-studies-paper-i-11\.pdf\?download=1#page=5$/);
});
