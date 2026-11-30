import {expect,test} from '@playwright/test';

test.skip(!process.env.UPSC_PDF_GS_PREVIEW, 'Run with the PDF syllabus preview enabled.');

test('a PDF syllabus selection reaches the test builder, with the same paper rendered offline',async({page},testInfo)=>{
  await page.addInitScript(()=>{window.print=()=>{};});
  await page.goto('/prepare/CSE');
  const library = page.locator('.scope-library-browser');
  await expect(library.getByRole('button',{name:'Add to test: General Science',exact:true})).toBeEnabled();
  await library.getByRole('button',{name:'Add to test: Indian and World Geography',exact:true}).click();
  await page.locator('.scope-test-summary').getByRole('button',{name:'Finalise test →',exact:true}).click();
  const settings = page.getByRole('dialog',{name:'Finalise test'});
  await expect(settings).toBeVisible();
  await expect(settings.getByRole('group',{name:'Selected topics'})).toContainText('Indian and World Geography');
  const created = page.waitForResponse(response=>response.url().endsWith('/api/practice-snapshots') && response.request().method()==='POST');
  const defaultCount = settings.getByRole('group',{name:'Questions',exact:true}).getByRole('button',{name:'10',exact:true});
  await defaultCount.click();
  await settings.getByRole('button',{name:'Start test →',exact:true}).click();
  const snapshot = await (await created).json();
  expect(snapshot.questions).toHaveLength(10);
  expect(new Set(snapshot.questions.map((question:{id:string})=>question.id)).size).toBe(10);
  await expect(page.locator('.question-heading')).toContainText('Question 1 of 10');
  await page.evaluate(snapshot=>sessionStorage.setItem('upsc-pyq-print:'+snapshot.id,JSON.stringify({snapshot,includeAnswerKey:true})),snapshot);
  await page.goto('/practice/'+snapshot.id+'/print');
  await expect(page.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled();
  await page.evaluate(()=>document.fonts.ready);
  await page.pdf({path:testInfo.outputPath('prelims-pdf-practice.pdf'),preferCSSPageSize:true});
});

test('mobile CDS GK and NDA GAT GS show their exam-specific topics',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  for(const [exam,view] of [['NDA','nda-gs'],['CDS','cds-gk']]){
    await page.goto('/prepare/'+exam+'?view='+view);
    const library = page.locator('.scope-library-browser');
    const examTopics = library.getByRole('button',{name:'Open '+exam+'-specific topics',exact:true});
    await expect(examTopics).toBeVisible();
    await expect(library.getByRole('button',{name:'Open Indian and World Geography',exact:true})).toBeVisible();
    await examTopics.click();
    await expect(library.locator('.scope-cards-heading h3')).toHaveText(exam+'-specific topics');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});


test('search links open the matching PDF syllabus location',async({page})=>{
  await page.goto('/?q='+encodeURIComponent('Benguela current'));
  const result = page.locator('.pyq-search-card').filter({hasText:'Which one among the following statements with reference to Benguela current'}).first();
  const link = result.getByRole('link');
  await expect(link).toContainText('Oceanography');
  await expect(link).toHaveAttribute('href',/pdf-gs%3Ageography/);
  await link.click();
  await expect(page.locator('.scope-cards-heading h3')).toContainText('Ocean Currents');
});
