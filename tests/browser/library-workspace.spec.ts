import { expect, test, type Page } from "@playwright/test";

const chapter = "Universe, Solar System, Shape and Size of Earth";
const browser = (page: Page) => page.locator(".scope-library-browser");
const summary = (page: Page) => page.locator(".scope-test-summary");
const open = (page: Page, name: string) => browser(page).getByRole("button", { name: `Open ${name}`, exact: true }).click();
const add = (page: Page, name: string) => browser(page).getByRole("button", { name: `Add to test: ${name}`, exact: true }).click();
const count = (page: Page) => summary(page).getByTestId("matching-count").locator("strong");
const heading = (page: Page) => browser(page).locator(".scope-cards-heading h3");
const physicalCount=async(page:Page)=>{
  const data=await(await page.request.get('/api/pyqs/inventory')).json();
  return data.nodes.find((node:{kind:string;label:string;legacyOnly?:boolean})=>node.kind==='head'&&node.label==='Physical Geography'&&!node.legacyOnly).questionCount as number;
};
const chapterUnionCount=async(page:Page,labels:string[],exams=['CSE','CAPF','CDS','NDA'])=>{
  const data=await(await page.request.get('/api/pyqs/inventory')).json();
  const topics=new Set(data.nodes.filter((node:{kind:string;label:string;legacyOnly?:boolean})=>node.kind==='topic'&&!node.legacyOnly&&labels.includes(node.label)).map((node:{id:string})=>node.id));
  expect(topics.size).toBe(labels.length);
  return new Set(data.nodes.filter((node:{kind:string;parentId:string;legacyOnly?:boolean})=>node.kind==='subtopic'&&!node.legacyOnly&&topics.has(node.parentId)).flatMap((node:{questionIdsByExam:Record<string,string[]>})=>exams.flatMap(exam=>node.questionIdsByExam[exam]||[]))).size;
};

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(browser(page).getByRole("button", { name: /^Open (?:Indian and World )?Geography$/ })).toBeEnabled();
});

test("the library header shows the exam and paper choices together", async ({ page }) => {
  const chooser = page.getByRole("group", { name: "Preparation exam", exact: true });
  await expect(chooser).toBeVisible();
  await expect(chooser.getByRole("button", { name: "UPSC CSE", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Preparation paper", exact: true }).getByRole("button", { name: "GS Paper I", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Change preparation selection", exact: true })).toHaveCount(0);
});

test('exam-source filters persist through thematic drill-down and recalculate level counts',async({page})=>{
  const filters=page.getByRole('region',{name:'Exam sources'}),nda=filters.getByRole('button',{name:/NDA/});
  const geography=browser(page).locator('.subject-overview').filter({has:page.getByRole('button',{name:'Open Geography',exact:true})});
  const initial=Number((await geography.getByText(/questions$/).textContent())?.replace(/\D/g,''));
  await expect(filters).toBeVisible();
  await expect(nda).toHaveAttribute('aria-pressed','true');
  await nda.click();
  await expect(nda).toHaveAttribute('aria-pressed','false');
  const filtered=Number((await geography.getByText(/questions$/).textContent())?.replace(/\D/g,''));
  expect(filtered).toBeLessThan(initial);
  await expect(geography.locator('.scope-card-source-counts [data-exam=NDA]')).toHaveCount(0);
  await add(page,'Geography');
  await expect(count(page)).toHaveText(filtered.toLocaleString('en-IN'));
  await open(page,'Geography');
  await expect(filters).toBeVisible();
  await expect(nda).toHaveAttribute('aria-pressed','false');
  await expect(browser(page).locator('.scope-card-source-counts [data-exam=NDA]')).toHaveCount(0);
});

test("opening and folding folders never adds questions", async ({ page }) => {
  const tree = page.getByRole("navigation", { name: "Syllabus" });
  const inventory=await(await page.request.get('/api/pyqs/inventory')).json();
  await expect(count(page)).toHaveText('0');
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await expect(heading(page)).toHaveText("Physical Geography");
  await expect(count(page)).toHaveText('0');
  await expect(summary(page).getByTestId("test-scope-label")).toContainText("No questions added");
  await expect(page.locator(".explorer-test-items li")).toHaveCount(0);
  await expect(tree.getByRole("region", { name: "Subject and section" })).toContainText("Geography");
  await expect(tree.getByRole("region", { name: "Chapters & subchapters" })).toBeVisible();
  await tree.getByRole("button", { name: chapter, exact: true }).click();
  await expect(tree.getByRole("button", { name: `Collapse ${chapter}`, exact: true })).toBeVisible();
  await tree.getByRole("button", { name: "Interior of the Earth", exact: true }).click();
  await expect(tree.getByRole("button", { name: `Expand ${chapter}`, exact: true })).toBeVisible();
  await expect(tree.getByRole("button", { name: "The Sun", exact: true })).toHaveCount(0);
  await tree.getByRole("button", { name: "Collapse Interior of the Earth", exact: true }).click();
  await expect(heading(page)).toHaveText("Interior of the Earth");
  await expect(browser(page).getByRole("checkbox")).toHaveCount(0);
  await expect(tree.getByRole("checkbox")).toHaveCount(0);
  await expect(browser(page).locator(".explorer-folder svg")).toHaveCount(0);
});

test('subject cards show proportional exam strips and independent add actions',async({page})=>{
  const data=await(await page.request.get('/api/pyqs/inventory')).json();
  const card=browser(page).locator('.subject-overview').filter({has:page.getByRole('button',{name:'Open Geography',exact:true})});
  const source=data.subjects.find((subject:{label:string})=>subject.label==='Geography');
  const strip=card.locator('.scope-card-source-strip');
  await expect(strip).toBeVisible();
  expect(await strip.locator('i').evaluateAll(nodes=>nodes.map(n=>(n as HTMLElement).dataset.exam))).toEqual(['CSE','CDS','CAPF','NDA']);
  for(const exam of ['CSE','CDS','CAPF','NDA']){
    const segment=strip.locator(`[data-exam=${exam}]`);
    expect(Number(await segment.evaluate(n=>getComputedStyle(n).flexGrow))).toBe(source.examCounts[exam]);
    await expect(card.locator(`.scope-card-source-counts [data-exam=${exam}]`)).toContainText(`${exam} ${source.examCounts[exam]}`);
  }
  await expect(card.getByRole('button',{name:'Add to test: Geography',exact:true})).toHaveText('+ Add to test');
  await page.screenshot({path:'tmp/subject-overview-desktop.png',fullPage:true});
  await add(page,'Geography');
  await expect(heading(page)).toHaveText('Subjects');
  await expect(card.getByRole('button',{name:'Added Geography',exact:true})).toBeDisabled();
  await open(page,'Geography');
  await expect(heading(page)).toHaveText('Geography');
  await page.goBack();
  for(const width of [1024,390,320]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  }
  await page.screenshot({path:'tmp/subject-overview-mobile.png',fullPage:true});
});

test('library panels stay aligned and the middle label follows the level',async({page})=>{
  await expect(page.locator('.library-column-label-left')).toHaveText('Library');
  await expect(page.locator('.library-column-label-middle')).toHaveText('Subjects');
  await expect(summary(page).getByRole('heading',{name:'Your test',exact:true})).toBeVisible();
  await expect(page.locator('.library-column-label-right')).toHaveCount(0);
  const aligned=async()=>{
    const tops=await Promise.all([
      page.locator('.syllabus-context-panel'),
      browser(page).locator('.scope-cards'),
      summary(page)
    ].map(async element=>(await element.boundingBox())!.y));
    expect(Math.max(...tops)-Math.min(...tops)).toBeLessThan(1);
  };
  await aligned();
  await page.screenshot({path:'tmp/library-aligned-columns.png',fullPage:true});
  await open(page,'Geography');
  await expect(page.locator('.library-column-label-middle')).toHaveText('Sections');
  await aligned();
  await open(page,'Physical Geography');
  await expect(page.locator('.library-column-label-middle')).toHaveText('Chapters');
  await aligned();
  await open(page,chapter);
  await expect(page.locator('.library-column-label-middle')).toHaveText('Subparts');
  await aligned();
});

test('clickable folder path, compact rows and setup cancellation preserve selection',async({page})=>{
  await page.screenshot({path:'tmp/library-organised-desktop.png',fullPage:true});
  await open(page,'Environment & Ecology');
  await open(page,'Biodiversity');
  const path=page.getByRole('navigation',{name:'Folder path'});
  await expect(path).toContainText('Subjects');
  await expect(path.getByRole('button',{name:'Environment & Ecology',exact:true})).toBeVisible();
  await expect(path.locator('[aria-current=location]')).toHaveText('Biodiversity');
  await browser(page).getByRole('button',{name:'Add entire folder',exact:true}).click();
  await summary(page).getByRole('button',{name:'Finalise test →',exact:true}).click();
  const selectedCount=await count(page).innerText();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('button',{name:'Close test setup',exact:true})).toBeVisible();
  await page.screenshot({path:'tmp/library-organised-setup.png',fullPage:true});
  await dialog.getByRole('button',{name:'Close test setup',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(count(page)).toHaveText(selectedCount);
  await summary(page).getByRole('button',{name:'Finalise test →',exact:true}).click();
  await dialog.getByRole('button',{name:'Offline - PDF paper',exact:true}).click();
  await dialog.getByRole('button',{name:'Online test',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'Online test',exact:true})).toHaveAttribute('aria-pressed','true');
  await dialog.getByRole('button',{name:'Close test setup',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await path.getByRole('button',{name:'Environment & Ecology',exact:true}).click();
  await expect(heading(page)).toHaveText('Environment & Ecology');
  await expect(count(page)).toHaveText(selectedCount);
  await path.getByRole('button',{name:'Subjects',exact:true}).click();
  await expect(heading(page)).toHaveText('Subjects');
  for(const width of [1600,1024,390,320]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  }
  await page.screenshot({path:'tmp/library-organised-mobile.png',fullPage:true});
});

test("browser and app Back follow folder history without changing selected questions", async ({ page }) => {
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await add(page, chapter);
  const selectedCount = await count(page).innerText();
  await open(page, chapter);
  const chapterURL = page.url();
  await expect(page).toHaveURL(/scope=/);
  await page.goBack();
  await expect(heading(page)).toHaveText("Physical Geography");
  await expect(count(page)).toHaveText(selectedCount);
  await page.goForward();
  await expect(heading(page)).toHaveText(chapter);
  await expect(count(page)).toHaveText(selectedCount);
  await page.reload();
  await expect(heading(page)).toHaveText(chapter);
  await expect(count(page)).toHaveText(selectedCount);
  await browser(page).getByRole('button', { name: 'Back to previous folder', exact: true }).click();
  await expect(heading(page)).toHaveText("Physical Geography");
  await expect(count(page)).toHaveText(selectedCount);
  await page.goForward();
  await expect(page).toHaveURL(chapterURL);
  await expect(heading(page)).toHaveText(chapter);
});

test("a direct folder link overrides a saved location and has a usable parent Back", async ({ page }) => {
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await open(page, chapter);
  const link = page.url();
  await page.context().clearCookies();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(link);
  await expect(heading(page)).toHaveText(chapter);
  await browser(page).getByRole('button', { name: 'Back to previous folder', exact: true }).click();
  await expect(heading(page)).toHaveText("Physical Geography");
});

test("economic current affairs can be browsed and added from either subject without duplicates", async ({ page }) => {
  await open(page, 'Economy');
  await open(page, 'Current Affairs');
  await expect(heading(page)).toHaveText('Current Affairs');
  for(const label of ['Budget and Economic Survey','Finance and Economic Policy','Sectoral Developments','Economic Reports and Indices']) {
    await expect(browser(page).getByRole('button',{name:`Open ${label}`,exact:true})).toBeVisible();
  }
  await add(page,'Economic Reports and Indices');
  const selectedCount=await count(page).innerText();
  await page.goBack();
  await page.goBack();
  await open(page,'Current Affairs');
  await open(page,'Economy & Development');
  await expect(browser(page).getByRole('button',{name:'Added Economic Reports and Indices',exact:true})).toBeDisabled();
  await expect(count(page)).toHaveText(selectedCount);
});

test("unnumbered chapters use the panel width and the library heading fits", async ({ page }, testInfo) => {
  await page.goto("/library");
  await open(page, "Geography");
  await open(page, "Human & Economic Geography");
  const label = page.locator(".syllabus-chapters-panel .syllabus-node-label").first();
  for (const width of [1600, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    if (width <= 820) await page.locator(".scope-syllabus-mobile-toggle").click();
    await expect(label).toBeVisible();
    const bounds = await label.boundingBox();
    expect(bounds!.width).toBeGreaterThan(100);
    expect(bounds!.height).toBeLessThan(70);
    if (width <= 820) await page.keyboard.press("Escape");
    const title = page.getByRole("heading", { name: "Question library", exact: true });
    const titleBounds = await title.boundingBox();
    expect(titleBounds!.x + titleBounds!.width).toBeLessThanOrEqual(width);
    expect(await title.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.screenshot({ path: testInfo.outputPath("human-geography-panel.png"), fullPage: false });
});

test('empty cart source choices apply to future additions',async({page})=>{
  await expect(count(page)).toHaveText('0');
  await summary(page).getByRole('button',{name:/^NDA\b/}).click();
  await open(page,'Geography');
  await open(page,'Physical Geography');
  await add(page,chapter);
  await expect(count(page)).toHaveText(String(await chapterUnionCount(page,[chapter],['CSE','CAPF','CDS'])));
  await expect(summary(page).getByRole('button',{name:/^NDA\b/})).toHaveText('NDA0');
  await summary(page).getByRole('button',{name:'Clear all',exact:true}).click();
  await expect(count(page)).toHaveText('0');
  await expect(summary(page).getByRole('button',{name:/^NDA\b/})).toHaveAttribute('aria-pressed','false');
});

test("adding parts is cumulative and keeps the folder open", async ({ page }, testInfo) => {
  const chapterCount=await chapterUnionCount(page,[chapter]);
  const combinedCount=await chapterUnionCount(page,[chapter,'Interior of the Earth']);
  const interiorCount=await chapterUnionCount(page,['Interior of the Earth']);
  const rocksCount=await chapterUnionCount(page,['Rocks and Minerals']);
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await add(page, chapter);
  await expect(heading(page)).toHaveText("Physical Geography");
  await expect(count(page)).toHaveText(String(chapterCount));
  await add(page, "Interior of the Earth");
  await expect(count(page)).toHaveText(String(combinedCount));
  await expect(page.locator(".explorer-test-items li")).toHaveCount(2);
  await expect(summary(page).getByTestId('test-scope-label')).toHaveText('2 parts');
  await expect(summary(page).locator('.test-item-number')).toHaveText(['1','2']);
  await expect(summary(page).locator('.test-item-path').first()).toHaveText('Geography › Physical Geography');
  await expect(summary(page).locator('.test-item-exams')).toHaveCount(0);
  const footer=summary(page).locator('.scope-dock-footer');
  const totalBounds=await footer.getByTestId('matching-count').boundingBox();
  const actionBounds=await footer.getByRole('button',{name:'Finalise test'}).boundingBox();
  expect(actionBounds!.y).toBeGreaterThanOrEqual(totalBounds!.y+totalBounds!.height);
  expect(actionBounds!.width).toBeCloseTo(totalBounds!.width,0);
  await page.screenshot({path:'tmp/test-cart-desktop.png',fullPage:true});
  await page.screenshot({ path: testInfo.outputPath("explorer-desktop.png"), fullPage: true });
  await open(page, "Rocks and Minerals");
  await expect(count(page)).toHaveText(String(combinedCount));
  await summary(page).getByRole("button", { name: `Remove ${chapter} from test`, exact: true }).click();
  await expect(heading(page)).toHaveText("Rocks and Minerals");
  await expect(count(page)).toHaveText(String(interiorCount));
  await summary(page).getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(heading(page)).toHaveText("Rocks and Minerals");
  await expect(count(page)).toHaveText('0');
  await expect(summary(page)).toContainText("No questions added");
});

test("adding a parent deduplicates a selected child and collapses the selection", async ({ page }) => {
  const chapterCount=await chapterUnionCount(page,[chapter]);
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await open(page, chapter);
  const first = browser(page).locator(".scope-card").first();
  await first.getByRole("button", { name: /^Add to test:/ }).click();
  await browser(page).getByRole("button", { name: "Add remaining", exact: true }).click();
  await expect(count(page)).toHaveText(String(chapterCount));
  await expect(page.locator(".explorer-test-items li")).toHaveCount(1);
  await expect(summary(page)).toContainText(chapter);
  await browser(page).getByRole("button", { name: "Back to previous folder", exact: true }).click();
  await expect(browser(page).getByRole("button", { name: `Added ${chapter}`, exact: true })).toBeDisabled();
});

test("different subjects combine into one paper and export the exact selection", async ({ page }) => {
  await page.context().addInitScript(() => { window.print = () => undefined; });
  const inventory=await(await page.request.get('/api/pyqs/inventory')).json();
  const chapterId=inventory.nodes.find((n:{label:string;kind:string})=>n.kind==='topic'&&n.label===chapter).id;
  const ids=new Set(inventory.nodes.filter((n:{kind:string;legacyOnly?:boolean;subjectId:string;parentId:string})=>n.kind==='subtopic'&&!n.legacyOnly&&(n.subjectId==='subject:polity'||n.parentId===chapterId)).flatMap((n:{questionIdsByExam:Record<string,string[]>})=>Object.values(n.questionIdsByExam).flat()));
  const expected=ids.size;
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await add(page, chapter);
  await page.getByRole("navigation", { name: "Syllabus" }).getByRole("button", { name: /^Subjects/ }).click();
  await add(page, "Polity & Governance");
  await expect(count(page)).toHaveText(expected.toLocaleString('en-IN'));
  await expect(page.locator(".explorer-test-items li")).toHaveCount(2);
  await summary(page).getByRole("button", { name: "Finalise test" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Offline - PDF paper", exact: true }).click();
  await dialog.getByRole("group", { name: "Questions", exact: true }).getByRole("button", { name: "All", exact: true }).click();
  await dialog.getByLabel("Answer key", { exact: true }).selectOption("yes");
  const popupPromise = page.waitForEvent("popup");
  await dialog.getByRole("button", { name: "Create PDF →", exact: true }).click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/\/practice\/.+\/print/);
  await expect(popup.locator(".print-question")).toHaveCount(expected);
  await popup.close();
});

test("exam choices carry across branches and zero sources retain selection", async ({ page }) => {
  const noNda=await chapterUnionCount(page,[chapter],['CSE','CAPF','CDS']);
  const combinedNoNda=await chapterUnionCount(page,[chapter,'Interior of the Earth'],['CSE','CAPF','CDS']);
  const combinedCse=await chapterUnionCount(page,[chapter,'Interior of the Earth','Rocks and Minerals'],['CSE']);
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await add(page, chapter);
  const sources = summary(page).getByRole("region", { name: "Exam sources" });
  await sources.getByRole("button", { name: /^NDA\b/ }).click();
  await expect(count(page)).toHaveText(String(noNda));
  await add(page, "Interior of the Earth");
  await expect(count(page)).toHaveText(String(combinedNoNda));
  for (const exam of ["CSE", "CAPF", "CDS"]) await sources.getByRole("button", { name: new RegExp(`^${exam}\\b`) }).click();
  await expect(count(page)).toHaveText("0");
  await expect(page.locator(".explorer-test-items li")).toHaveCount(2);
  await expect(summary(page).getByRole("button", { name: "Finalise test" })).toBeDisabled();
  await open(page, "Rocks and Minerals");
  await browser(page).getByRole("button", { name: "Add entire folder" }).click();
  await expect(count(page)).toHaveText("0");
  await sources.getByRole("button", { name: /^CSE\b/ }).click();
  await expect(count(page)).toHaveText(String(combinedCse));
});

test("only added parts enter online or PDF setup", async ({ page }) => {
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await expect(summary(page).getByRole("button", { name: "Finalise test" })).toBeDisabled();
  await browser(page).getByRole('button',{name:'Add entire folder',exact:true}).click();
  await summary(page).getByRole("button", { name: "Finalise test" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`${await physicalCount(page)} available MCQs`);
  await expect(dialog.getByRole("group", { name: "Questions", exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Answer key", { exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Offline - PDF paper", exact: true }).click();
  await expect(dialog.getByLabel("Answer key", { exact: true })).toBeVisible();
});

test("selection, folder, expanded branches, and sources restore on reload", async ({ page }) => {
  const noNda=await chapterUnionCount(page,[chapter],['CSE','CAPF','CDS']);
  await open(page, "Geography");
  await open(page, "Physical Geography");
  await add(page, chapter);
  await summary(page).getByRole("button", { name: /^NDA\b/ }).click();
  await open(page, "Interior of the Earth");
  await page.reload();
  await expect(heading(page)).toHaveText("Interior of the Earth");
  await expect(count(page)).toHaveText(String(noNda));
  await expect(summary(page).getByRole("button", { name: /^NDA\b/ })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("navigation", { name: "Syllabus" }).getByRole("button", { name: "Collapse Interior of the Earth", exact: true })).toBeVisible();
});

test("deepest subpart renders once and keyboard navigation opens folders", async ({ page }) => {
  await browser(page).getByRole("button", { name: "Open Geography", exact: true }).focus();
  await page.keyboard.press("Enter");
  await open(page, "Physical Geography");
  await open(page, chapter);
  const leafName = await browser(page).locator(".explorer-folder").first().getAttribute("aria-label");
  await browser(page).locator(".explorer-folder").first().click();
  await expect(heading(page)).toHaveText(leafName!.replace(/^Open /, ""));
  await expect(browser(page).locator(".scope-card")).toHaveCount(0);
  await expect(browser(page).getByRole("button", { name: "Add entire folder" })).toBeVisible();
});

test("mobile library drawer and test panel remain independently usable", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/library");
  await page.locator(".scope-syllabus-mobile-toggle").click();
  const tree = page.getByRole("navigation", { name: "Syllabus" });
  await tree.getByRole("button", { name: "Geography", exact: true }).click();
  await expect(heading(page)).toHaveText("Geography");
  await expect(tree).not.toBeVisible();
  await browser(page).getByRole("button", { name: "Select topics", exact: true }).click();
  const physicalGeography = browser(page).getByRole("checkbox", { name: "Physical Geography", exact: true });
  await physicalGeography.click();
  await page.locator(".explorer-test-toggle").click();
  await expect(summary(page)).toBeVisible();
  const panelBounds=await summary(page).boundingBox();
  expect(panelBounds!.x+panelBounds!.width).toBeLessThanOrEqual(390);
  await expect(count(page)).toHaveText(String(await physicalCount(page)));
  await page.screenshot({ path: testInfo.outputPath("explorer-mobile.png"), fullPage: true });
  await page.screenshot({ path: 'tmp/test-cart-mobile.png', fullPage: true });
  await summary(page).getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(heading(page)).toHaveText("Geography");
  const closeTestPanel=summary(page).getByRole("button", { name: "Close test panel", exact: true });
  await expect(closeTestPanel).toBeFocused();
  await closeTestPanel.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator(".scope-mobile-bar").getByRole("button", { name: "Finalise test" })).toBeDisabled();
  await expect(physicalGeography).not.toBeChecked();
  await physicalGeography.click();
  await page.locator(".scope-mobile-bar").getByRole("button", { name: "Finalise test" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
