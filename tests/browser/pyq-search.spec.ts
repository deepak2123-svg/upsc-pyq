import {expect,test} from '@playwright/test';

test('searches reviewed PYQ stems and option text without exposing answers',async({page})=>{
 await page.goto('/');const search=page.getByRole('search');await search.getByLabel('PYQ term').fill('HBrO₄');await search.getByRole('button',{name:'Search'}).click();
 await expect(page).toHaveURL(/\?q=HBrO/);await expect(page.getByText('1 matching MCQ',{exact:true})).toBeVisible();const card=page.locator('.pyq-search-card');await expect(card).toHaveCount(1);await expect(card).toContainText('Hypobromous acid');await expect(card).toContainText('HBrO₄');await expect(card).not.toContainText('Correct answer');
 await expect(card.getByText('Syllabus location')).toBeVisible();
 const option=card.getByRole('button',{name:/^B:/});
 await option.click();
 await expect(card.locator('.is-correct')).toHaveCount(1);
 await expect(option).toContainText('Correct');
 await expect(option).toBeFocused();
 await expect(card.getByRole('status')).toHaveText('Correct.');
 const location=card.getByRole('link',{name:/Open .* in the NDA syllabus/});
 await expect(location).toHaveAttribute('href',/\/prepare\/NDA\?scope=/);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('keeps search focused for an unmatched term',async({page})=>{
 await page.goto('/?q=term-that-cannot-exist-94721');await expect(page.getByText(/No reviewed MCQs match/)).toBeVisible();await expect(page.getByText('CSE question library',{exact:true})).toHaveCount(0);
});

test('checks a materially corrected live search question at its current revision',async({page})=>{
 await page.goto('/?q=asean');
 const card=page.locator('.pyq-search-card').filter({hasText:'became the 11th member of ASEAN in 2025'});
 await expect(card).toHaveCount(1);
 await card.getByRole('button',{name:/Timor-Leste/}).click();
 await expect(card.getByRole('button',{name:/^A:/})).toHaveClass(/is-correct/);
 await expect(card).not.toContainText('excluded from scoring');
 await expect(card).not.toContainText('provisional key');
});

test('summarises all four exams and groups matching MCQs newest first',async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?q=asean');
 const summary=page.getByRole('navigation',{name:'Filter search results by exam'});
 await expect(summary.locator(':scope > a')).toHaveCount(5);
 expect(await summary.locator(':scope > a').evaluateAll(items=>items.map(item=>item.querySelector('strong')?.textContent))).toEqual(['All','CSE','CAPF','CDS','NDA']);
 const pillBox=await summary.locator(':scope > a').first().boundingBox();
 expect(pillBox?.width).toBeLessThanOrEqual(160);
 const groups=page.locator('.pyq-search-exam-group');
 expect(await groups.count()).toBeGreaterThan(1);
 await expect(groups.first().locator('.pyq-search-exam-cards')).toHaveCSS('column-count','2');
 for(const group of await groups.all()){
  await expect(group).toHaveCSS('border-top-style','solid');
  const years=(await group.locator('.pyq-search-card>header>span').allTextContents()).map(label=>Number(label.match(/\b(20\d{2})\b/)?.[1]));
  expect(years).toEqual([...years].sort((a,b)=>b-a));
 }
 await page.setViewportSize({width:1600,height:900});
 await expect(groups.first().locator('.pyq-search-exam-cards')).toHaveCSS('column-count','3');
 await page.setViewportSize({width:2200,height:1200});
 await expect(groups.first().locator('.pyq-search-exam-cards')).toHaveCSS('column-count','4');
 await page.setViewportSize({width:390,height:844});
 await expect(groups.first().locator('.pyq-search-exam-cards')).toHaveCSS('column-count','1');
});

test('filters the full corpus by exam before paging and restores the source with Back',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?q=the');
  const filters=page.getByRole('navigation',{name:'Filter search results by exam'});
  await filters.getByRole('link',{name:/^CSE/}).click();
  await expect(page).toHaveURL(/q=the&exam=CSE$/);
  await expect(filters.getByRole('link',{name:/^CSE/})).toHaveAttribute('aria-current','page');
  const cards=page.locator('.pyq-search-card');
  await expect(cards).toHaveCount(20);
  await expect(page.locator('.pyq-search-exam-group h2')).toHaveText(['CSE']);
  await expect(page.locator('.pyq-search-summary')).toContainText('Showing 1–20');
  const firstPage=await cards.locator('header>span').allTextContents();
  await page.getByRole('link',{name:'Next',exact:true}).click();
  await expect(page).toHaveURL(/q=the&exam=CSE&page=2$/);
  await expect(page.locator('.pyq-search-summary')).toContainText('Showing 21–40');
  await expect(cards).toHaveCount(20);
  expect((await cards.locator('header>span').allTextContents()).every(label=>!firstPage.includes(label))).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/q=the&exam=CSE$/);
  await expect(cards.locator('header>span')).toHaveText(firstPage);
  await filters.getByRole('link',{name:/^All/}).click();
  await expect(page).toHaveURL(/q=the$/);
});

test('keeps the shared menu and search usable across phone and intermediate widths',async({page})=>{
  await page.goto('/?q='+encodeURIComponent('Term'.repeat(39)));
  const search=page.getByRole('search');
  const input=search.getByLabel('PYQ term');
  const submit=search.getByRole('button',{name:'Search PYQs'});
  const menu=page.getByRole('button',{name:'Menu'});
  const nav=page.getByRole('navigation',{name:'Primary navigation'});
  for(const width of [320,390,430,431,600,820]){
    await page.setViewportSize({width,height:844});
    await expect(menu).toBeVisible();
    await expect(nav).toBeHidden();
    await expect(input).toHaveCSS('font-size','16px');
    expect((await submit.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded','true');
  await expect(nav.getByRole('link')).toHaveText(['Library','Practice Official Papers','Trends','Attempts','Bookmarks']);
  await page.keyboard.press('Tab');
  await expect(nav.getByRole('link',{name:'Library'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(menu).toBeFocused();
  await search.getByRole('button',{name:'Clear search term'}).click();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await menu.click();
  await nav.getByRole('link',{name:'Bookmarks'}).click();
  await expect(page).toHaveURL(/\/bookmarks$/);
  await expect(nav).toBeHidden();
});

test('announces a recoverable check error and an incorrect answer on retry',async({page})=>{
  await page.goto('/?q=HBrO₄');
  const card=page.locator('.pyq-search-card');
  const option=card.getByRole('button',{name:/^A:/});
  await page.route('**/api/practice/check',route=>route.abort(),{times:1});
  await option.click();
  await expect(card.getByRole('alert')).toContainText('Choose an option to try again.');
  await option.click();
  await expect(option).toContainText('Incorrect');
  await expect(card.getByRole('status')).toHaveText('Incorrect. Correct answer: B.');
});
