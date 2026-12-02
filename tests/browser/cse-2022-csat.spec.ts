import {expect,test} from '@playwright/test';

test('2022 CSAT shows the benchmark after the official drop and exports all scored choices',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2022-csat');
  await expect(page.getByText(/79 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timeLimit=page.getByLabel(/Use the 120-minute/);
  await timeLimit.check();
  const [print]=await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const printed=(number:number)=>print.locator('[data-question-id="cse-2022-csat-'+number+'"]');
  await expect(printed(2)).toContainText('Passage—1: see Question 1.');
  await expect(printed(3)).toContainText('the Sutlej-Ganga Plains and the Deccan Plateau');
  await expect(printed(3)).toContainText('rainy season.');
  await expect(printed(8).locator('.katex')).toHaveCount(1);
  await expect(printed(70).locator('.katex .mfrac')).toHaveCount(4);
  await expect(printed(74).locator('.katex')).toHaveCount(1);
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(40);
  await expect(print.locator('.print-drop-note')).toHaveCount(1);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(1);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2022_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2022_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();

  await timeLimit.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await choices.getByRole('button',{name:'A 1 and 2 only',exact:true}).click();
  await page.getByRole('button',{name:'Question 3, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('Sutlej-Ganga Plains');
  await choices.getByRole('button',{name:'B 2 and 3 only',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 3, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.67 / 197.5');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(1);
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 3',exact:true}).click();
  await expect(page.locator('.result-question-prompt')).toContainText('Sutlej-Ganga Plains');
});

test('2022 CSAT stays separate from GS in Papers, Trends and the PYQ search',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2022, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs','UPSC dropped Q36.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByText(/\d+ questions · 6 components/)).toBeVisible();
  await expect(page.getByRole('link',{name:'2022',exact:true})).toHaveAttribute('href','/papers/cse-2022-csat');
  await expect(page.getByRole('columnheader',{name:'79 / 80'})).toBeVisible();
  await page.goto('/?q=2022%20deforestation%20and%20denudation');
  const found=page.locator('.pyq-search-card').filter({hasText:'CSE 2022 · GS-II · Q3'});
  await expect(found.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/inference-and-assumptions.*view=cse-csat/);
  await found.getByRole('link',{name:/^Original source for /}).click();
  await expect(page.getByText(/Sutlej-Ganga Plains/, {exact:false}).first()).toBeVisible();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 5'})).toHaveAttribute('href',/general-studies-paper-ii-7-1\.pdf\?download=1#page=5$/);
});
