import {expect,test} from '@playwright/test';

test('PYQ trends filters exam, paper, year and term from real catalogue data',async({page})=>{
 await page.goto('/trends');
 await expect(page.getByRole('link',{name:'Trends',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'NDA · GAT · English'})).toBeVisible();
 await expect(page.getByText('Historical question analysis')).toBeHidden();
 const table=page.getByRole('table');
 const expectLevelTwo=async()=>{
  const before=await table.locator('tbody tr').count(),toggle=table.locator('.trend-component-toggle').first();
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  expect(await table.locator('tbody tr').count()).toBeGreaterThan(before);
 };
 expect(await table.locator('tbody tr').count()).toBeGreaterThan(1);
 await expectLevelTwo();
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await expect(page.getByRole('group',{name:'GAT section'})).toBeVisible();
 await page.getByRole('button',{name:'Science',exact:true}).click();
 await expect(page.getByRole('heading',{name:'NDA · GAT · Science'})).toBeVisible();
 expect(await table.locator('tbody tr').count()).toBeGreaterThan(1);
 await expectLevelTwo();
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await page.getByRole('button',{name:'GS',exact:true}).click();
 await expect(page.getByRole('heading',{name:'NDA · GAT · GS'})).toBeVisible();
 expect(await table.locator('tbody tr').count()).toBeGreaterThan(1);
 await expectLevelTwo();
 await expect(table).toBeVisible();
 await expect(table.getByRole('columnheader',{name:'Rank & component'})).toBeVisible();
 await expect(table.getByRole('columnheader',{name:'Share'})).toBeVisible();
 await expect(table.locator('thead')).toContainText('I');await expect(table.locator('thead')).toContainText('II');
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await page.getByRole('button',{name:'Mathematics',exact:true}).click();
 await expect(page.getByRole('heading',{name:'NDA · Mathematics'})).toBeVisible();
 await expect(table.getByRole('button', {name: /NDA Mathematics/})).toBeVisible();
 await expectLevelTwo();
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await page.getByRole('button',{name:'UPSC CDS',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CDS · General Knowledge'})).toBeVisible();
 expect(await table.locator('tbody tr').count()).toBeGreaterThan(1);
 await expectLevelTwo();
 const yearColumns = table.locator('thead tr:first-child th[colspan]');
 const visibleYears = await yearColumns.allTextContents();
 await page.getByRole('button',{name:'Last 5',exact:true}).click();
 await expect(yearColumns).toHaveText(visibleYears.slice(0, 5));
 await page.getByRole('button',{name:'English',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CDS · English'})).toBeVisible();
 await expect(page.getByText('No official CDS English questions have been imported yet.')).toBeVisible();
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await page.getByRole('button',{name:'Elementary Mathematics',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CDS · Elementary Mathematics'})).toBeVisible();
 await expect(page.getByText('No official CDS Elementary Mathematics questions have been imported yet.')).toBeVisible();
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await page.getByRole('button',{name:'UPSC CSE',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CSE · GS Paper I'})).toBeVisible();
 expect(await table.locator('tbody tr').count()).toBeGreaterThan(1);
 await expectLevelTwo();
 await expect(table.locator('thead')).toContainText('Questions');
 await expect(table.getByRole('link',{name:'Open in library →'})).toHaveCount(0);
 await page.getByRole('button',{name:'GS Paper II / CSAT',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CSE · GS Paper II / CSAT'})).toBeVisible();
 await expect(page.getByText('No official CSE GS Paper II / CSAT questions have been imported yet.')).toBeVisible();
});

test('mobile trend cards use the same component and topic counts as the desktop table', async ({ page }, testInfo) => {
 await page.goto('/trends');
 await expect(page.getByRole('heading', {name: 'PYQ Trends', level: 1})).toBeVisible();
 const matrix = page.getByRole('region', {name: 'Question counts by year and term'});
 await matrix.focus();
 await expect(matrix).toBeFocused();
 const firstComponent = matrix.locator('.trend-component-row').first();
 const component = (await firstComponent.locator('.trend-component-toggle strong').innerText()).trim();
 const total = Number(await firstComponent.locator('.trend-total').innerText()).toLocaleString('en-IN');
 const years = await matrix.locator('thead tr:first-child th[colspan]').allTextContents();
 const componentCounts = (await firstComponent.locator('td:not(.trend-total):not(.trend-share)').allTextContents())
  .map(value => value === '—' ? '0' : value);
 await firstComponent.locator('button').click();
 const firstTopic = firstComponent.locator('+ .trend-subcomponent-row');
 const topic = (await firstTopic.locator('.trend-subcomponent-title strong').innerText()).trim();
 const topicCounts = (await firstTopic.locator('td:not(.trend-total):not(.trend-share)').allTextContents())
  .map(value => value === '—' ? '0' : value);
 await firstComponent.locator('button').click();

 await page.setViewportSize({width: 320, height: 568});
 await expect(matrix).toBeHidden();
 const list = page.getByRole('list', {name: 'Components ranked by question count'});
 const firstCard = list.getByRole('button').first();
 await expect(firstCard).toContainText(component);
 await expect(firstCard).toContainText(`${total} questions`);
 expect((await firstCard.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await firstCard.click();
 await expect(firstCard).toHaveAttribute('aria-expanded', 'true');
 const componentYears = page.getByRole('table', {name: `${component} by year`});
 await expect(componentYears.getByRole('columnheader')).toHaveText(['Year', 'Term I', 'Term II']);
 await expect(componentYears.getByRole('rowheader')).toHaveText(years);
 await expect(componentYears.getByRole('cell')).toHaveText(componentCounts);
 await page.getByRole('button', {name: 'Topics', exact: true}).click();
 await expect(componentYears).toBeHidden();
 const firstTopicToggle = list.locator('.trend-topic-list button').first();
 await expect(firstTopicToggle).toContainText(topic);
 await firstTopicToggle.click();
 await expect(firstTopicToggle).toHaveAttribute('aria-expanded', 'true');
 const topicYears = page.getByRole('table', {name: `${topic} by year`});
 await expect(topicYears.getByRole('cell')).toHaveText(topicCounts);

 const lastFive = page.getByRole('button', {name: 'Last 5', exact: true});
 expect((await lastFive.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await lastFive.click();
 await expect(topicYears.getByRole('rowheader')).toHaveText(years.slice(0, 5));
 for (const width of [320, 390, 768]) {
  await page.setViewportSize({width, height: 844});
  await expect(matrix).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await page.setViewportSize({width: 390, height: 844});
 await page.screenshot({path: testInfo.outputPath('trends-phone-years.png')});

 await page.getByRole('button', {name: 'Change preparation selection'}).click();
 await page.getByRole('button', {name: 'UPSC CSE', exact: true}).click();
 await expect(page.getByRole('heading', {name: 'CSE · GS Paper I'})).toBeVisible();
 await expect(topicYears).toBeHidden();
 await list.getByRole('button').first().click();
 await expect(page.getByRole('table').getByRole('columnheader')).toHaveText(['Year', 'Questions']);
});
