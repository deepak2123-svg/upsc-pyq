import {expect,test} from '@playwright/test';

test('2023 GS preserves its source table and withdrawal through practice, results and export',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2023-gs-i');
  await expect(page.getByText(/99 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(100,{timeout:35_000});
  const awards=print.locator('[data-question-id="cse-2023-gs-i-95"]').getByRole('table',{name:'Question table'});
  await expect(awards.getByRole('columnheader')).toHaveCount(0);
  await expect(awards.getByRole('cell',{name:'Dronacharya Award',exact:true})).toBeVisible();
  if (process.env.CSE_2023_GS_QA_PDF) {
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2023_GS_QA_PDF,format:'A4',printBackground:true});
  }
  await expect(print.locator('.print-drop-note')).toHaveCount(1);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(1);
  await print.close();

  await page.getByRole('button',{name:'Start 100-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await page.getByRole('button',{name:'Question 2, not answered',exact:true}).click();
  await expect(page.getByRole('columnheader',{name:'Port',exact:true})).toBeVisible();
  await choices.getByRole('button',{name:'A Only one pair',exact:true}).click();
  await page.getByRole('button',{name:'Question 95, not answered',exact:true}).click();
  await choices.getByRole('button',{name:'B Only two',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 95, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('cell',{name:'Dronacharya Award',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.33 / 198');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(1);
  await page.getByRole('button',{name:'Review question 95',exact:true}).click();
  await expect(page.getByRole('cell',{name:'Dronacharya Award',exact:true})).toBeVisible();
});

test('2023 GS uses the corrected printed identity in legacy links, search and Trends',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2023, 100 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs','UPSC dropped Q34.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-gs');
  await expect(page.getByRole('link',{name:'2023',exact:true})).toHaveAttribute('href','/papers/cse-2023-gs-i');
  await page.goto('/pyqs/CSE/2023/cse-2023-gs-i-24');
  await expect(page.getByText('CSE 2023 · GS-I · Question 14')).toBeVisible();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 7'})).toHaveAttribute('href',/general-studies-paper-i-6-1\.pdf#page=7$/);
  await page.goto('/?q=2023%20Dronacharya');
  const card=page.locator('.pyq-search-card').filter({hasText:'CSE 2023 · GS-I · Q95'});
  await expect(card.getByRole('cell',{name:'Dronacharya Award',exact:true})).toBeVisible();
  await expect(card.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/view=cse-gs/);
});
