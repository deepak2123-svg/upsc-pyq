import { expect, test } from '@playwright/test';

test('2024 GS retains source numbers, tables and dropped questions through practice and the PDF', async ({page, context}) => {
  test.setTimeout(90_000);
  await context.addInitScript(() => {window.print = () => undefined;});
  await page.goto('/papers/cse-2024-gs-i');
  await expect(page.getByText(/97 scored \/ 100 printed/)).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(100,{timeout:35_000});
  const ordered = (id:string) => print.locator('[data-question-id="'+id+'"]');
  await expect(ordered('cse-2024-gs-i-9').getByRole('columnheader')).toHaveCount(4);
  await expect(ordered('cse-2024-gs-i-9').getByRole('cell',{name:'Gersoppa'})).toBeVisible();
  await expect(ordered('cse-2024-gs-i-69').getByRole('cell',{name:'Air Commodore'})).toBeVisible();
  const corrected = ordered('cse-2024-gs-i-95');
  await expect(corrected).toContainText('Question 96');
  await expect(corrected).toContainText('Net-Zero Industry Act');
  await expect(ordered('cse-2024-gs-i-series-a-95')).toContainText('Prorogation');
  for (const number of [20,52,57]) {
    const dropped = ordered('cse-2024-gs-i-'+number);
    await expect(dropped).toContainText('Question '+number);
    await expect(dropped).toContainText('Dropped by UPSC · No marks');
    await expect(dropped.locator('.print-option-list [data-option-key]')).toHaveCount(4);
  }
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await print.emulateMedia({media:'print'});
  await print.pdf({path:'tmp/cse-2024-gs-i/practice.pdf',format:'A4',printBackground:true});
  await expect(print.locator('.print-drop-note')).toHaveCount(3);
  await expect(print.locator('.print-answer-key').getByRole('cell',{name:'Dropped',exact:true})).toHaveCount(3);
  await print.close();

  await page.getByRole('button',{name:'Start 100-question test →'}).click();
  const choices = page.getByRole('group',{name:'Answer options'});
  await page.getByRole('button',{name:'Question 9, not answered',exact:true}).click();
  await expect(page.getByRole('table',{name:'Question table'}).getByRole('columnheader')).toHaveCount(4);
  await choices.getByRole('button',{name:'A Only one',exact:true}).click();
  await page.getByRole('button',{name:'Question 45, not answered',exact:true}).click();
  const oldChoice=choices.getByRole('button',{name:'C Only three',exact:true});
  await oldChoice.click();
  await expect(oldChoice).toHaveAttribute('aria-pressed','true');
  await expect(oldChoice).toBeEnabled();
  await page.getByRole('button',{name:'Question 20, not answered',exact:true}).click();
  await expect(page.getByText('Dropped by UPSC · Does not count toward your score.')).toBeVisible();
  await expect(choices.getByRole('button')).toHaveCount(4);
  await choices.getByRole('button').first().click();
  await page.reload();
  await expect(choices.getByRole('button').first()).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'Question 20, answered',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Question 45, answered',exact:true})).toBeVisible();
  await expect(page.getByRole('complementary',{name:'Question palette'})).toContainText('2/97 scored questions answered');
  await page.getByRole('button',{name:'Question 45, answered',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('cell',{name:'Mineral exploration'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('2 of 97 scored questions');
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('1.33 / 194');
  await expect(page.locator('.answer-status.dropped-by-upsc')).toHaveCount(3);
  const droppedResult = page.getByRole('button',{name:'Review question 20',exact:true}).locator('xpath=ancestor::tr');
  await expect(droppedResult.getByRole('cell').nth(1)).toHaveText('A');
  await expect(droppedResult.getByRole('cell').last()).toHaveText('0');
  await page.getByRole('button',{name:'Review question 45',exact:true}).click();
  await expect(page.getByRole('table',{name:'Question table'}).getByRole('cell',{name:'Mineral exploration'})).toBeVisible();
  await page.goto('/attempts');
  await expect(page.locator('.library-list')).toContainText('2 / 97');
  await expect(page.locator('.library-list')).toContainText('50% accuracy');
});

test('2024 GS coverage and registered exclusions appear in Papers and Trends', async ({page}) => {
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper I 2024, 100 questions/}).click();
  const cart = page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper I · 100 MCQs', 'UPSC dropped Q20, Q52, Q57.']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  const sameBodyStyle = () => cart.locator('.paper-cart-items li > div > span').evaluateAll(([count, dropped]) => {
    const body = getComputedStyle(count);
    const note = getComputedStyle(dropped);
    return body.fontSize === note.fontSize && body.color === note.color && body.fontWeight === note.fontWeight;
  });
  expect(await sameBodyStyle()).toBe(true);
  await page.setViewportSize({width:390,height:844});
  await expect(cart.getByText('UPSC dropped Q20, Q52, Q57.',{exact:true})).toBeVisible();
  expect(await sameBodyStyle()).toBe(true);
  await cart.getByRole('button',{name:'Start selected paper →'}).click();
  await page.getByRole('button',{name:'Questions',exact:true}).click();
  await page.getByRole('dialog',{name:'Questions',exact:true}).getByRole('button',{name:'Question 20, not answered',exact:true}).click();
  await expect(page.getByText('Dropped by UPSC · Does not count toward your score.')).toBeVisible();
  await page.goto('/trends?exam=CSE&view=cse-gs');
  await expect(page.getByRole('columnheader',{name:/97 \/ 100/})).toBeVisible();
  await expect(page.getByRole('link',{name:'2024',exact:true})).toHaveAttribute('href','/papers/cse-2024-gs-i');
});

test('search and legacy question links show the reviewed edition and original PDF page', async ({page}) => {
  await page.goto('/?q=Air%20Commodore%20Gersoppa');
  await expect(page.getByText('No reviewed MCQs match this term.')).toBeVisible();
  await page.goto('/?q=Gersoppa');
  const geography = page.locator('.pyq-search-card').filter({hasText:'CSE 2024 · GS-I · Q9'});
  await expect(geography.getByRole('columnheader',{name:'Waterfall'})).toBeVisible();
  await geography.getByRole('link',{name:/^Original source for /}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 5'})).toHaveAttribute('href',/general-studies-paper-i-4-1\.pdf#page=5$/);
  await page.goto('/pyqs/CSE/2024/cse-2024-gs-i-95');
  await expect(page.getByText('CSE 2024 · GS-I · Question 96')).toBeVisible();
  await expect(page.locator('.pyq-stem')).toContainText('Net-Zero Industry Act');
  await page.goto('/?q=2025%20degradation%20of%20ecosystems');
  const csat = page.locator('.pyq-search-card').filter({hasText:'CSE 2025 · GS-II · Q2'});
  await expect(csat.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/view=cse-csat/);
  await csat.getByRole('link',{name:/^Original source for /}).click();
  await expect(page.locator('.pyq-stem')).toContainText('Maintaining an ecosystem just to conserve biodiversity');
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 3'})).toHaveAttribute('href',/PAPER-II-26052025-1\.pdf#page=3$/);
});
