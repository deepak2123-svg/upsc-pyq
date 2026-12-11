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

test('a CAPF result links to the shared GS leaf and launches with the original source', async ({ page, request }) => {
  const id = 'capf-2024-i-85';
  const leafId = 'pdf-gs:current-events/topics/07/subtopic:current-affairs:environment-geography:climate-and-conservation-developments:climate-negotiations';
  const inventory = await (await request.get('/api/pyqs/inventory?preparationExam=CSE')).json();
  const leaf = inventory.nodes.find((node: { id: string }) => node.id === leafId);
  expect(leaf.questionIdsByExam.CAPF).toContain(id);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?q=COP-29&exam=CAPF');
  const card = page.locator('.pyq-search-card').filter({ hasText: 'CAPF 2024' }).filter({ hasText: 'COP-29' }).first();
  const syllabus = card.getByRole('link', { name: /Climate negotiations/i });
  await expect(syllabus).toHaveAttribute('href', new RegExp(encodeURIComponent(leafId)));
  await syllabus.click();
  await expect(page.locator('.scope-cards-heading h3')).toHaveText('Climate negotiations');
  const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
  const capf = sources.getByRole('button', { name: /^CAPF,/ });
  await expect(capf).toBeEnabled();
  if (await capf.getAttribute('aria-pressed') !== 'true') await capf.click();
  for (const name of ['CSE', 'CDS', 'NDA']) {
    const button = sources.getByRole('button', { name: new RegExp('^' + name + ',') });
    if (await button.isEnabled() && await button.getAttribute('aria-pressed') === 'true') await button.click();
  }
  await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
  await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Finalise test' });
  await dialog.getByRole('button', { name: 'All', exact: true }).click();
  const created = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const snapshot = await response.json();
  expect(snapshot.questions.map((question: { id: string }) => question.id).sort()).toEqual([...leaf.questionIdsByExam.CAPF].sort());
  expect(snapshot.questions.find((question: { id: string }) => question.id === id)).toMatchObject({
    exam: 'CAPF', year: 2024, paper: 'I', questionNumber: 85,
  });
  await expect(page).toHaveURL(/\/practice\//);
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

test('desktop GS subjects, sections and chapters use inline syllabus numbering', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/prepare/NDA?view=nda-gs');
  const library = page.locator('.scope-library-browser');
  const cards = library.locator('.scope-card-grid > .subject-overview');
  const titles = [
    'Indian and World Geography',
    'History of India and Indian National Movement',
    'Current Events of National and International Importance',
    'Indian Polity and Governance',
    'Economic and Social Development',
    'Environmental Ecology, Biodiversity, and Climate Change',
    'General Science',
    'NDA-specific topics',
  ];
  await expect(cards).toHaveCount(titles.length);
  const sidebar = page.getByRole('navigation',{name:'Syllabus',exact:true});
  for (const [index,title] of titles.entries()) {
    const name = cards.nth(index).locator('h4 button > span').first();
    await expect(name).toBeVisible();
    await expect(name).toHaveText((index+1)+'. '+title);
    await expect(sidebar.getByRole('button',{name:title,exact:true}).locator('.scope-syllabus-number')).toHaveText((index+1)+'.');
  }
  const geography = cards.first();
  await expect(geography.getByRole('button',{name:'Add to test: Indian and World Geography',exact:true})).toBeEnabled();
  await geography.getByRole('button',{name:'Open Indian and World Geography',exact:true}).click();
  await expect(library.locator('.scope-cards-heading h3')).toHaveText('Indian and World Geography');
  for (const [index,section] of ['Physical Geography','Indian Geography','World Geography'].entries()) {
    const row = library.getByRole('button',{name:'Open '+section,exact:true});
    await expect(row).toBeVisible();
    await expect(row.locator('.scope-syllabus-number')).toHaveText((index+1)+'.');
    await expect(sidebar.getByRole('button',{name:section,exact:true}).locator('.scope-syllabus-number')).toHaveText((index+1)+'.');
  }
  await library.getByRole('button',{name:'Open Physical Geography',exact:true}).click();
  for (const [index,chapter] of ['Earth’s structure','Plate tectonics and continental drift','Geomorphic processes','Landforms'].entries()) {
    const label = `${index + 1}. ${chapter}`;
    await expect(library.getByRole('button',{name:`Open ${chapter}`,exact:true})).toContainText(label);
    await expect(sidebar.getByRole('button',{name:chapter,exact:true})).toContainText(label);
  }
});

test('GS numbering is visible on phones when browsing and selecting', async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/prepare/CDS?view=cds-gk');
  const library = page.locator('.scope-library-browser');
  const geography = library.getByRole('button',{name:'Open Indian and World Geography',exact:true});
  await expect(geography.locator('.scope-syllabus-number')).toHaveText('1.');
  await expect(geography.locator('.scope-syllabus-number')).toBeVisible();
  const history = library.getByRole('button',{name:'Open History of India and Indian National Movement',exact:true});
  await expect(history.locator('.scope-syllabus-number')).toHaveText('2.');
  await geography.click();
  await expect(library.getByRole('button',{name:'Open World Geography',exact:true}).locator('.scope-syllabus-number')).toHaveText('3.');
  await library.getByRole('button',{name:'Select topics',exact:true}).click();
  const section = library.getByRole('checkbox',{name:'World Geography',exact:true});
  await expect(section.locator('.scope-syllabus-number')).toBeVisible();
  await expect(section.locator('.scope-syllabus-number')).toHaveText('3.');
  await library.getByRole('button',{name:'Done',exact:true}).click();
  await library.getByRole('button',{name:'Open Physical Geography',exact:true}).click();
  const chapter = library.getByRole('button',{name:'Open Earth’s structure',exact:true});
  await expect(chapter.locator('.scope-syllabus-number')).toBeVisible();
  await expect(chapter).toContainText('1. Earth’s structure');
});

test('Geography folders show the correct subparts and continuous numbering', async ({page}) => {
  const physical = 'pdf-gs:geography/physical-geography';
  const library = page.locator('.scope-library-browser');
  const numberedRows = library.locator('.explorer-folder .scope-syllabus-number');
  const openFolder = (id: string) => page.goto('/prepare/CSE?view=cse-gs&scope='+encodeURIComponent(id));
  const folders = [
    {id:physical+'/08', title:'Weather and climate', number:8},
    {id:physical+'/10', title:'Pressure belts and wind systems', number:10},
    {id:'pdf-gs:geography/indian-geography/09', title:'Agriculture', number:9},
  ];
  for (const [index, folder] of folders.entries()) {
    await page.setViewportSize(index === 2 ? {width:390,height:844} : {width:1600,height:1000});
    await openFolder(folder.id);
    await expect(library.getByRole('heading', {name:folder.title, exact:true})).toBeVisible();
    await expect(library.getByText('Subparts', {exact:true})).toBeVisible();
    await expect(numberedRows.first()).toBeVisible();
    const count = await numberedRows.count();
    expect(count).toBeGreaterThan(1);
    await expect(numberedRows).toHaveText(Array.from({length:count}, (_, i) => `${folder.number}.${i+1}`));
    await expect(library.getByText(/Universe, Solar System|Latitudes, Longitudes|^Agriculture and Irrigation$|^Atmospheric Pressure, Winds and Circulation$/)).toHaveCount(0);
  }
  await openFolder(physical+'/08/universe-solar-system-shape-and-size-of-earth');
  await expect(library.getByRole('heading', {name:'Earth’s motions and seasons', exact:true})).toBeVisible();
  const orbit = library.locator('.scope-card').filter({hasText:'Earth’s orbit and day–night cycle'});
  await expect(orbit).toContainText('2 questions');
  await expect(numberedRows).toHaveText(['20.1','20.2','20.3','20.4','20.5']);
  expect(new URL(page.url()).searchParams.get('scope')).toBe(physical+'/20');
});

test('CDS English, CDS Mathematics and NDA Science all show numbered sections', async ({page}) => {
  const library = page.locator('.scope-library-browser');
  for (const [exam, view, scope, count] of [
    ['CDS','cds-english','subject:english',4],
    ['CDS','cds-maths','subject:cds-mathematics',5],
    ['NDA','nda-science','subject:science',7],
  ] as const) {
    await page.goto('/prepare/'+exam+'?view='+view+'&scope='+encodeURIComponent(scope), { waitUntil: 'domcontentloaded' });
    const expected = Array.from({length:count}, (_, i) => `${i+1}.`);
    await expect(library.locator('.explorer-folder .scope-syllabus-number')).toHaveText(expected);
    await expect(page.locator('.syllabus-sections .scope-syllabus-number')).toHaveText(expected);
  }
});
