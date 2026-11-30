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


test('the compact explorer restores the exact IDs of an older saved draft',async({page,request})=>{
  const data = await (await request.get('/api/pyqs/inventory?preparationExam=NDA')).json();
  const leaf = data.nodes.find((node:{id:string})=>node.id==='subtopic:economy:development:development-policy:five-year-plans');
  const expected = leaf.questionIdsByExam.NDA.slice(0,2);
  expect(expected).toHaveLength(2);
  const scope = {...leaf,questionIdsByExam:{NDA:expected,CDS:[],CSE:[],CAPF:[]}};
  await page.addInitScript(draft=>sessionStorage.setItem('upsc-pyq-builder:preparation-v1:NDA',JSON.stringify(draft)),{
    version:8,inventoryVersion:4,taxonomyVersion:data.taxonomyVersion.replace(/:prelims-pdf-v1$/,''),
    viewId:'nda-gs',paths:{[leaf.id]:['NDA']},frozenScopes:[scope],enabledExams:['NDA'],count:'all',
  });
  await page.goto('/prepare/NDA');
  await page.locator('.scope-test-summary').getByRole('button',{name:'Finalise test →',exact:true}).click();
  const settings = page.getByRole('dialog',{name:'Finalise test'});
  const created = page.waitForResponse(response=>response.url().endsWith('/api/practice-snapshots') && response.request().method()==='POST');
  await settings.getByRole('button',{name:'Start test →',exact:true}).click();
  const snapshot = await (await created).json();
  expect(snapshot.questions.map((question:{id:string})=>question.id).sort()).toEqual(expected.sort());
});

test('desktop GS subject cards show their titles and open the syllabus', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/prepare/NDA?view=nda-gs');
  const library = page.locator('.scope-library-browser');
  const cards = library.locator('.scope-card-grid > .subject-overview');
  const titles = [
    'Current Events of National and International Importance',
    'History of India and Indian National Movement',
    'Indian and World Geography',
    'Indian Polity and Governance',
    'Economic and Social Development',
    'Environmental Ecology, Biodiversity, and Climate Change',
    'General Science',
    'NDA-specific topics',
  ];
  await expect(cards).toHaveCount(titles.length);
  for (const [index,title] of titles.entries()) {
    await expect(cards.nth(index).locator('h4').getByText(title,{exact:true})).toBeVisible();
  }
  const geography = cards.nth(2);
  await expect(geography.getByRole('button',{name:'Add to test: Indian and World Geography',exact:true})).toBeEnabled();
  await geography.getByRole('button',{name:'Open Indian and World Geography',exact:true}).click();
  await expect(library.locator('.scope-cards-heading h3')).toHaveText('Indian and World Geography');
  await expect(library.getByRole('button',{name:'Open Physical Geography',exact:true})).toBeVisible();
});
