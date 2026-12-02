import {expect,test} from '@playwright/test';

test('2020 CSAT keeps the data tables and cross-page passages through practice and export',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2020-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timer=page.getByLabel(/Use the 120-minute/);
  await timer.check();
  const [print]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Offline - PDF paper'}).click()]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const item=(number:number)=>print.locator('[data-question-id="cse-2020-csat-'+number+'"]');
  await expect(item(11)).toContainText('⊗');
  await expect(item(18).getByRole('columnheader',{name:'Average marks in Hindi'})).toBeVisible();
  await expect(item(22)).toContainText('discharged into the sea every year');
  await expect(item(27)).toContainText('Passage—5: see Question 26.');
  await expect(item(50).locator('.print-option-list .katex')).toHaveCount(4);
  await expect(item(52).getByRole('columnheader',{name:'Death rate'})).toBeVisible();
  await expect(item(66)).toContainText('religion alone.');
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await print.emulateMedia({media:'print'});
  await expect(item(37)).toHaveCSS('break-inside','avoid');
  await expect(item(41)).toHaveCSS('break-inside','auto');
  const pdf=await print.pdf({path:process.env.CSE_2020_CSAT_QA_PDF,format:'A4',printBackground:true});
  // Chromium writes a page dictionary for each sheet. The former
  // keep-whole-question layout took 15 sheets for this passage-heavy paper.
  const pageCount=pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length??0;
  expect(pageCount).toBeGreaterThan(0);
  expect(pageCount).toBeLessThan(15);
  await print.close();

  await timer.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:/^A /}).click();
  await page.getByRole('button',{name:'Question 18, not answered',exact:true}).click();
  await choices.getByRole('button',{name:'A 7·8',exact:true}).click();
  await page.getByRole('button',{name:'Question 52, not answered',exact:true}).click();
  await expect(page.getByRole('columnheader',{name:'Death rate'})).toBeVisible();
  await choices.getByRole('button',{name:/^D 1971/}).click();
  await page.getByRole('button',{name:'Question 27, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('agri-trade');
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 52, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 52',exact:true}).click();
  await expect(page.getByRole('columnheader',{name:'Death rate'})).toBeVisible();
});

test('2020 CSAT connects Tables to the 2020 paper and original source',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2020, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByRole('link',{name:'2020',exact:true})).toHaveAttribute('href','/papers/cse-2020-csat');
  await page.goto('/?q=2020%20natural%20growth%20rate');
  const question=page.locator('.pyq-search-card').filter({hasText:'CSE 2020 · GS-II · Q52'});
  await expect(question.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/tables.*view=cse-csat/);
  await question.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 33'})).toHaveAttribute('href',/general-studies-paper-ii-11\.pdf\?download=1#page=33$/);
});
