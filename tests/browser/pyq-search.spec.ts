import {expect,test} from '@playwright/test';

test('searches reviewed PYQ stems and option text without exposing answers',async({page})=>{
 await page.goto('/');const search=page.getByRole('search');await search.getByLabel('PYQ term').fill('HBrO₄');await search.getByRole('button',{name:'Search'}).click();
 await expect(page).toHaveURL(/\?q=HBrO/);await expect(page.getByText('1 matching MCQ',{exact:true})).toBeVisible();const card=page.locator('.pyq-search-card');await expect(card).toHaveCount(1);await expect(card).toContainText('Hypobromous acid');await expect(card).toContainText('HBrO₄');await expect(card).not.toContainText('Correct answer');
 await expect(card.getByText('Syllabus location')).toBeVisible();
 await card.getByRole('radio',{name:/HBrO₄/}).click();
 await expect(card.locator('.is-correct')).toHaveCount(1);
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
 await card.getByRole('radio',{name:/Timor-Leste/}).click();
 await expect(card.getByRole('radio',{name:/^A:/})).toHaveClass(/is-correct/);
 const feedback=card.getByRole('status');
 await expect(feedback.getByText('Correct',{exact:true})).toBeVisible();
 await expect(feedback).not.toContainText(/excluded from scoring|placeholder/i);
});

test('filters all sources before paging, keeps the URL, and preserves the responsive result columns',async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?q=india');
 const filters=page.getByRole('navigation',{name:'Filter by exam'});
 await expect(filters.getByRole('link')).toHaveCount(5);
 await expect(filters.getByRole('link',{name:/^All,/})).toHaveAttribute('aria-current','true');
 const cards=page.locator('.pyq-search-card');
 await expect(cards).toHaveCount(20);
 const groups=page.locator('.pyq-search-exam-group');
 const nda=filters.getByRole('link',{name:/^NDA,/});
 await nda.click();
 await expect(page).toHaveURL('/?q=india&exam=NDA');
 await expect(nda).toHaveAttribute('aria-current','true');
 await expect(groups).toHaveCount(1);
 await expect(groups.first().getByRole('heading',{name:'NDA',exact:true})).toBeVisible();
 await expect(cards).toHaveCount(20);
 const headers=cards.locator('.pyq-search-card-header > .pyq-search-source');
 const firstPage=await headers.allTextContents();
 const years=firstPage.map(label=>Number(label.match(/\b(20\d{2})\b/)?.[1]));
 expect(years.every(Number.isFinite)).toBe(true);
 expect(years).toEqual([...years].sort((a,b)=>b-a));
 const paging=page.getByRole('navigation',{name:'Search pages'});
 await paging.getByRole('link',{name:'Next'}).click();
 await expect(page).toHaveURL('/?q=india&exam=NDA&page=2');
 await expect(paging.getByText(/Page 2 of/)).toBeVisible();
 await expect(cards).toHaveCount(20);
 const secondPage=await headers.allTextContents();
 expect(secondPage.some(label=>firstPage.includes(label))).toBe(false);
 await page.reload();
 await expect(paging.getByText(/Page 2 of/)).toBeVisible();
 expect(await headers.allTextContents()).toEqual(secondPage);
 await page.goBack();
 await expect(paging.getByText(/Page 1 of/)).toBeVisible();
 expect(await headers.allTextContents()).toEqual(firstPage);

 const masonry=groups.first().locator('.pyq-search-exam-cards');
 await expect(masonry).toHaveCSS('column-count','2');
 await page.setViewportSize({width:1600,height:900});
 await expect(masonry).toHaveCSS('column-count','3');
 await page.setViewportSize({width:2200,height:1200});
 await expect(masonry).toHaveCSS('column-count','4');
 for(const width of [320,412]){
  await page.setViewportSize({width,height:847});
  await expect(masonry).toHaveCSS('column-count','1');
  const boxes=await filters.getByRole('link').evaluateAll(links=>links.map(link=>{
   const {top,height}=link.getBoundingClientRect();
   return {top,height};
  }));
  expect(new Set(boxes.map(box=>box.top)).size).toBe(1);
  expect(Math.min(...boxes.map(box=>box.height))).toBeGreaterThanOrEqual(44);
 }
 for(const exam of ['CSE','CAPF','CDS']){
  await filters.getByRole('link',{name:new RegExp(`^${exam},`)}).click();
  await expect(page).toHaveURL(`/?q=india&exam=${exam}`);
  await expect(groups).toHaveCount(1);
  await expect(groups.first().getByRole('heading',{name:exam,exact:true})).toBeVisible();
 }
});

test('wraps long direct search terms within a narrow viewport',async({page})=>{
 await page.setViewportSize({width:320,height:568});
 await page.goto(`/?q=${'x'.repeat(360)}`);
 await expect(page.getByRole('heading',{name:/Results for/})).toBeVisible();
 await expect(page.getByRole('searchbox',{name:'PYQ term'})).toHaveValue('x'.repeat(160));
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
