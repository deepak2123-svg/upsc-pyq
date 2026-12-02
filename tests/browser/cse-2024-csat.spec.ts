import { expect, test } from '@playwright/test';

test('2024 CSAT prints the complete booklet and restores official scoring after reload', async ({page, context}) => {
  test.setTimeout(90_000);
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto('/papers/cse-2024-csat');
  await expect(page.getByText('80 scored / 80 printed', {exact:false})).toBeVisible();
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  const useTimeLimit = page.getByLabel(/Use the 120-minute/);
  await useTimeLimit.check();
  const [print] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button',{name:'Offline - PDF paper'}).click(),
  ]);
  await expect(print.locator('.print-question')).toHaveCount(80,{timeout:35_000});
  await expect(print.getByRole('table',{name:'Paper summary'})).toContainText('120 min');
  const printed = (number:number) => print.locator('[data-question-id="cse-2024-csat-'+number+'"]');
  await expect(printed(2)).toContainText('Passage—1: see Question 1.');
  await expect(printed(9).locator('.katex')).toHaveCount(1);
  await expect(printed(13)).toContainText('regardless of how inflammatory the content may be');
  await expect(printed(14)).toContainText('Passage—2: see Question 13.');
  await expect(printed(63)).toContainText('in the midst of a sea of poverty');
  await expect(printed(76)).toContainText('not greater than (≯)');
  await expect(printed(79)).toContainText('3, 14, 39, 84, *, 258');
  await expect(print.locator('.print-answer-key tbody tr')).toHaveCount(40);
  await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await print.emulateMedia({media:'print'});
  await print.pdf({path:'tmp/cse-2024-csat/practice.pdf',format:'A4',printBackground:true});
  await print.close();

  await useTimeLimit.uncheck();
  await page.getByRole('button',{name:'Start 80-question test →'}).click();
  const choices = page.getByRole('group',{name:'Answer options'});
  await expect(choices.getByRole('button')).toHaveCount(4);
  await choices.getByRole('button',{name:'B 2 and 3 only',exact:true}).click();
  await page.getByRole('button',{name:'Question 6, not answered',exact:true}).click();
  await choices.getByRole('button',{name:'A 3',exact:true}).click();
  await page.getByRole('button',{name:'Question 13, not answered',exact:true}).click();
  await expect(page.locator('.practice-prompt')).toContainText('regardless of how inflammatory the content may be');
  const chosen = choices.getByRole('button',{name:/Social media are not ideal or moral/});
  await chosen.click();
  await expect(chosen).toHaveAttribute('aria-pressed','true');
  await expect(chosen).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('button',{name:'Question 13, answered',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await page.getByRole('button',{name:'Finish and view results',exact:true}).click();
  await expect(page.locator('.result-final-score')).toContainText('4.17 / 200');
  await expect(page.getByText('CSAT benchmark 66 / 200 · below benchmark')).toBeVisible();
  await page.getByRole('button',{name:'Review question 13',exact:true}).click();
  await expect(page.locator('.result-question-prompt')).toContainText('regardless of how inflammatory the content may be');
});

test('2024 CSAT has its own paper and study-topic links', async ({page}) => {
  await page.goto('/papers');
  await page.getByRole('button',{name:/CSE · GS Paper II \/ CSAT 2024, 80 questions/}).click();
  const cart = page.getByRole('complementary',{name:'Selected paper'});
  await expect(cart.locator('.paper-cart-items li > div > span')).toHaveText(['GS Paper II / CSAT · 80 MCQs']);
  await expect(cart.getByRole('link')).toHaveCount(0);
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByText(/\d+ questions · 6 components/)).toBeVisible();
  await expect(page.getByRole('link',{name:'2024',exact:true})).toHaveAttribute('href','/papers/cse-2024-csat');
  await page.getByRole('button',{name:/General Mental Ability/}).click();
  await expect(page.getByRole('link',{name:'Mental ability',exact:true})).toHaveAttribute('href',/view=cse-csat.*mental-ability/);
  await page.goto('/?q=2024%20calendar%20for%20the%20year%202025');
  const found = page.locator('.pyq-search-card').filter({hasText:'CSE 2024 · GS-II · Q38'});
  await expect(found.getByRole('link',{name:/in the CSE syllabus/})).toHaveAttribute('href',/clocks-and-calendars.*view=cse-csat/);
  await found.getByRole('link',{name:/^Original source for /}).click();
  await expect(page.getByRole('link',{name:'Original question booklet · PDF page 19'})).toHaveAttribute('href',/general-studies-paper-ii-4-1\.pdf#page=19$/);
});

test('CSAT sections show their syllabus numbers on desktop and mobile', async ({page}) => {
  await page.goto('/prepare/CSE?view=cse-csat&scope=subject%3Acsat');
  const library = page.locator('.scope-library-browser');
  const sections = library.locator('.explorer-folder .scope-syllabus-number');
  const numbers = ['1.', '2.', '3.', '4.', '5.', '6.'];
  await expect(sections).toHaveText(numbers);
  await expect(page.locator('.scope-syllabus-rail .syllabus-sections .scope-syllabus-number')).toHaveText(numbers);
  await expect(library.getByRole('button',{name:'Open General Mental Ability',exact:true})).toContainText('4. General Mental Ability');

  await page.setViewportSize({width:390,height:844});
  await expect(sections.first()).toBeVisible();
  await library.getByRole('button',{name:'Select topics',exact:true}).click();
  await expect(library.getByRole('checkbox',{name:'Data Interpretation',exact:true})).toContainText('6. Data Interpretation');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await library.getByRole('button',{name:'Done',exact:true}).click();
  await library.getByRole('button',{name:'Open General Mental Ability',exact:true}).click();
  await expect(library.getByRole('button',{name:'Open Mental ability',exact:true})).toContainText('1. Mental ability');
  await library.getByRole('button',{name:'Open Mental ability',exact:true}).click();
  await expect(library.locator('.scope-card').filter({hasText:'Clocks and calendars'}).locator('.explorer-folder .scope-syllabus-number')).toHaveText('1.5');
});
