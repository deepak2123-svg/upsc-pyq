import {expect,test} from '@playwright/test';

test('2023 CSAT preserves shared context, formulae and scoring through the full paper flow',async({page,context})=>{
  test.setTimeout(90_000);
  await context.addInitScript(()=>{window.print=()=>undefined;});
  await page.goto('/papers/cse-2023-csat');
  await expect(page.getByText(/80 scored \/ 80 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const timeLimit=page.getByLabel(/Use the 120-minute/);
  await timeLimit.check();
  const [print]=await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const printed=(number:number)=>print.locator('[data-question-id="cse-2023-csat-'+number+'"]');
  await expect(printed(8).locator('.katex')).toHaveCount(1);
  await expect(printed(15).locator('.mfrac')).toHaveCount(1);
  await expect(printed(32)).toContainText('Passage—1: see Question 31.');
  await expect(printed(33)).toContainText('not well-researched or regulated issues');
  await expect(printed(34)).toContainText('Passage—2: see Question 33.');
  await expect(printed(70)).toContainText('P × Q, P − T, T ÷ R, R ± S');
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(40);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  if(process.env.CSE_2023_CSAT_QA_PDF){
    await print.emulateMedia({media:'print'});
    await print.pdf({path:process.env.CSE_2023_CSAT_QA_PDF,format:'A4',printBackground:true});
  }
  await print.close();

  await timeLimit.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices=page.getByRole('group',{name:'Answer options'});
  await expect(choices.getByRole('button')).toHaveCount(4);
  await choices.getByRole('button',{name:/To mitigate water crisis/}).click();
  await page.getByRole('button',{name:'Question 8, not answered',exact:true}).click();
  await choices.getByRole('button',{name:'A 2',exact:true}).click();
  await page.getByRole('button',{name:'Question 33, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('not well-researched or regulated issues');
  await choices.getByRole('button',{name:'B 2 only',exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 33, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 33',exact:true}).click();
  await expect(page.locator('.result-question-prompt')).toContainText('not well-researched or regulated issues');
});

test('2023 CSAT is separately listed and links to the reviewed CSAT subtopic and original page',async({page})=>{
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2023, 80 questions/}).click();
  const cart=page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByText('559 questions · 6 components')).toBeVisible();
  await expect(page.getByRole('link',{name:'2023',exact:true})).toHaveAttribute('href','/papers/cse-2023-csat');
  await page.getByRole('button',{name:/Basic Numeracy/}).click();
  await expect(page.getByRole('link',{name:'Measurement',exact:true})).toHaveAttribute('href',/view=cse-csat.*measurement/);
  await page.goto('/?q=2023%20rectangular%20floor');
  const found=page.locator('.pyq-search-card').filter({hasText:'CSE 2023 · GS-II · Q67'});
  await expect(found.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/area-and-tiling.*view=cse-csat/);
  await found.getByRole('link',{name:'Open question and source'}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 37'})).toHaveAttribute('href',/general-studies-paper-ii-6-1\.pdf#page=37$/);
});
