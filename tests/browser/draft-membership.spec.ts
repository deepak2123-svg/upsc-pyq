import {expect,test} from '@playwright/test';

test('a saved exact subset survives catalogue growth, reload, source changes and online setup',async({page,request},testInfo)=>{
  const data=await(await request.get('/api/pyqs/inventory')).json();
  const leaf=data.nodes.find((n:any)=>n.kind==='subtopic'&&!n.legacyOnly&&n.subjectId==='subject:geography'&&n.questionIdsByExam.CSE.length>2);
  const id=leaf.questionIdsByExam.CSE[0];
  const scope={id:leaf.id,subjectId:leaf.subjectId,label:leaf.label,parentId:leaf.parentId,order:leaf.order,questionIdsByExam:{...leaf.questionIdsByExam,CSE:[id]}};
  const draft={version:6,inventoryVersion:4,taxonomyVersion:data.taxonomyVersion,paths:{[leaf.id]:['CSE']},frozenScopes:[scope],focusId:leaf.parentId,expandedIds:[],enabledExams:['CSE'],count:'all',order:'newest',durationMinutes:20};
  await page.goto(`/library?scope=${encodeURIComponent(leaf.parentId)}`);
  await page.waitForFunction(()=>sessionStorage.getItem('upsc-pyq-builder:v3:all')!==null);
  await page.evaluate(draft=>sessionStorage.setItem('upsc-pyq-builder:v3:all',JSON.stringify(draft)),draft);
  await page.reload();
  const summary=page.locator('.scope-test-summary'),count=summary.getByTestId('matching-count').locator('strong');
  await expect(count).toHaveText('1');
  await expect(page.locator('.explorer-test-items li')).toHaveCount(1);
  await expect(page.locator('.scope-library-browser').getByRole('button',{name:`Open ${leaf.label}`,exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('saved-exact-subset.png'),fullPage:true});
  const source = page.getByRole('region', { name: 'Exam sources' }).getByRole('button', { name: /^CSE,/ });
  await source.click();
  await expect(count).toHaveText('0');
  await expect(summary.getByRole('button',{name:/^Finalise test/})).toBeDisabled();
  await source.click();
  await expect(count).toHaveText('1');
  await page.reload();
  await expect(count).toHaveText('1');
  await summary.getByRole('button',{name:/^Finalise test/}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name: "Online test", exact: true}).click();
  await expect(dialog.getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('spinbutton',{name:'Custom question count'})).toBeHidden();
  await expect(dialog.locator('.compact-setup-footer strong')).toHaveText('1');
  await expect(dialog.getByLabel('Time limit',{exact:true})).toHaveValue('20');
  const response=page.waitForResponse(response=>response.url().endsWith('/api/practice-snapshots')&&response.request().method()==='POST');
  await dialog.getByRole('button',{name:'Start test →',exact:true}).click();
  const result=await(await response).json();
  expect(result.matchingCount).toBe(1);
  expect(result.recipe.count).toBe('all');
  expect(result.questions.map((q:any)=>q.id)).toEqual([id]);
  expect(result.recipe.frozenScopes[0].id).toBe(`draft:${leaf.id}`);
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  await expect(page.locator('.question-heading')).toContainText('Question 1 of 1');
});

test('an older broken preparation draft recovers only the exact frozen target question', async ({ page, request }) => {
  const inventory = await (await request.get('/api/pyqs/inventory?preparationExam=NDA')).json();
  const leaf = inventory.nodes.find((node: { label: string }) => node.label === 'Climate negotiations');
  const [id] = leaf.questionIdsByExam.NDA;
  const empty = { CSE: [], CAPF: [], CDS: [], NDA: [] };
  await page.goto('/prepare/NDA');
  const draftKey = 'upsc-pyq-builder:preparation-v1:NDA';
  await page.waitForFunction(key => sessionStorage.getItem(key) !== null, draftKey);
  await page.evaluate(({ key, draft }) => sessionStorage.setItem(key, JSON.stringify(draft)), {
    key: draftKey,
    draft: {
      version: 6, inventoryVersion: inventory.version, taxonomyVersion: inventory.taxonomyVersion,
      paths: { [leaf.id]: [] }, focusId: leaf.id, enabledExams: ['CSE'], yearsByExam: empty, count: 'all',
      frozenScopes: [{ id: leaf.id, subjectId: leaf.subjectId, label: leaf.label, parentId: leaf.parentId,
        order: leaf.order, questionIdsByExam: { ...empty, NDA: [id] } }],
    },
  });
  await page.reload();
  const cart = page.locator('.scope-dock');
  await expect(cart.getByTestId('matching-count').locator('strong')).toHaveText('1');
  await cart.getByRole('button', { name: /^Finalise test/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Finalise test' });
  await expect(dialog.getByRole('button', { name: 'All', exact:true })).toHaveAttribute('aria-pressed','true');
  await expect(dialog.locator('.compact-setup-footer strong')).toHaveText('1');
  const created = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: /^Start test/ }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const result = await response.json();
  expect(result.questions.map((question: { id: string }) => question.id)).toEqual([id]);
});

test('unverifiable pre-membership working drafts require confirmation, not silent enlargement',async({page,request})=>{
  const data=await(await request.get('/api/pyqs/inventory')).json();
  const leaf=data.nodes.find((n:any)=>n.kind==='subtopic'&&!n.legacyOnly&&n.questionIdsByExam.CSE.length>2);
  await page.goto(`/library?scope=${encodeURIComponent(leaf.parentId)}`);
  await page.waitForFunction(()=>sessionStorage.getItem('upsc-pyq-builder:v3:all')!==null);
  await page.evaluate(({leaf,version})=>sessionStorage.setItem('upsc-pyq-builder:v3:all',JSON.stringify({version:5,inventoryVersion:4,taxonomyVersion:version,paths:{[leaf.id]:['CSE']},focusId:leaf.parentId,count:20,order:'newest',durationMinutes:30})),{leaf,version:data.taxonomyVersion});
  await page.reload();
  await expect(page.locator('.explorer-test-items li')).toHaveCount(0);
  await expect(page.getByText('This older selection has no question-membership record. Re-add its parts to confirm the current questions.')).toBeVisible();
  await expect(page.locator('.scope-test-summary')).toContainText('No questions added');
  await expect(page.locator('.scope-test-summary').getByRole('button',{name:/^Finalise test/})).toBeDisabled();
});

test('explicit Add remaining replaces the saved subset and PDF uses that exact current union',async({page,request})=>{
  await page.addInitScript(()=>{window.print=()=>{};});
  const data=await(await request.get('/api/pyqs/inventory')).json();
  const leaf=data.nodes.find((n:any)=>n.kind==='subtopic'&&!n.legacyOnly&&n.subjectId==='subject:geography'&&n.questionIdsByExam.CSE.length>2);
  const scope={id:leaf.id,subjectId:leaf.subjectId,label:leaf.label,parentId:leaf.parentId,order:leaf.order,questionIdsByExam:{...leaf.questionIdsByExam,CSE:leaf.questionIdsByExam.CSE.slice(0,1)}};
  await page.goto(`/library?scope=${encodeURIComponent(leaf.parentId)}`);
  await page.waitForFunction(()=>sessionStorage.getItem('upsc-pyq-builder:v3:all')!==null);
  await page.evaluate(({scope,leaf,version})=>sessionStorage.setItem('upsc-pyq-builder:v3:all',JSON.stringify({version:6,inventoryVersion:4,taxonomyVersion:version,paths:{[leaf.id]:['CSE']},frozenScopes:[scope],focusId:leaf.parentId,enabledExams:['CSE'],count:'all',order:'newest'})),{scope,leaf,version:data.taxonomyVersion});
  await page.reload();
  const summary=page.locator('.scope-test-summary'),browser=page.locator('.scope-library-browser');
  await expect(summary.getByTestId('matching-count').locator('strong')).toHaveText('1');
  await browser.getByRole('button',{name:`Add to test: ${leaf.label}`,exact:true}).click();
  await expect(summary.getByTestId('matching-count').locator('strong')).toHaveText(String(leaf.questionIdsByExam.CSE.length));
  await expect(page.locator('.explorer-test-items li')).toHaveCount(1);
  await summary.getByRole('button',{name:/^Finalise test/}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name: "Offline - PDF paper", exact: true}).click();
  const response=page.waitForResponse(response=>response.url().endsWith('/api/practice-snapshots')&&response.request().method()==='POST');
  const popup=page.waitForEvent('popup');
  await dialog.getByRole('button',{name: "Create PDF →",exact:true}).click();
  const result=await(await response).json();
  expect(result.recipe.count).toBe('all');
  expect(result.questions.map((q:any)=>q.id).sort()).toEqual([...leaf.questionIdsByExam.CSE].sort());
  const print=await popup;
  await expect(print.locator('.print-question')).toHaveCount(leaf.questionIdsByExam.CSE.length);
  await print.close();
});
