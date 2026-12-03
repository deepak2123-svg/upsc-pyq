import {expect,test} from '@playwright/test';

test('PYQ trends filters exam, paper, year and term from real catalogue data',async({page})=>{
 await page.goto('/trends?exam=NDA');
 await expect(page.getByRole('link',{name:'Trends',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'NDA · GAT · English'})).toBeVisible();
 await expect(page.getByText('Historical question analysis')).toBeHidden();
 const table=page.getByRole('table');
 const picker=page.getByRole('button',{name:'Change preparation selection'});
 const openPicker=async()=>{
  if(await picker.getAttribute('aria-expanded')==='false')await picker.click();
 };
 const expectLevelTwo=async()=>{
  const before=await table.locator('tbody tr').count(),toggle=table.locator('.trend-component-toggle').first();
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(toggle).toBeEnabled();
  await toggle.press('Space');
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
 await expect(table.locator('.trend-component-row')).toHaveCount(1);
 await expectLevelTwo();
 await page.getByRole('button',{name:'Change preparation selection'}).click();
 await page.getByRole('button',{name:'UPSC CDS',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CDS · General Knowledge'})).toBeVisible();
 expect(await table.locator('tbody tr').count()).toBeGreaterThan(1);
 await expectLevelTwo();
 if(await picker.getAttribute('aria-expanded')==='true')await picker.click();
 const lastFive=page.getByRole('button',{name:'Last 5',exact:true});
 await lastFive.click();
 await expect(lastFive).toHaveAttribute('aria-pressed','true');
 await expect(table.locator('thead tr').first().getByRole('columnheader',{name:/^20\d{2}$/})).toHaveCount(5);
 await openPicker();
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
 await expect(table.locator('thead')).toContainText('99 / 100');
 await expect(table.getByRole('link',{name:'Open in library →'})).toHaveCount(0);
 await openPicker();
 await page.getByRole('button',{name:'GS Paper II / CSAT',exact:true}).click();
 await expect(page.getByRole('heading',{name:'CSE · GS Paper II / CSAT'})).toBeVisible();
 await expect(table.getByRole('link',{name:'2024',exact:true})).toHaveAttribute('href','/papers/cse-2024-csat');
 expect(await table.getByRole('columnheader',{name:'80 / 80',exact:true}).count()).toBeGreaterThanOrEqual(3);
 await expectLevelTwo();
});

test('annual rankings show real CSE GS counts and respond to range and highlight controls',async({page})=>{
 await page.goto('/trends');
 await expect(page.getByRole('heading',{name:'CSE · GS Paper I'})).toBeVisible();
 const chart=page.getByRole('region',{name:'Annual ranking chart'}).getByRole('group',{name:'Component ranks by year'});
 const points=chart.locator('[data-year][data-count][data-rank][data-component]');
 const years=()=>points.evaluateAll(nodes=>[...new Set(nodes.map(node=>Number(node.getAttribute('data-year'))))].sort((a,b)=>a-b));
 await expect(chart).toBeVisible();
 await expect.poll(years).toEqual(Array.from({length:10},(_,index)=>2017+index));

 const latest=await chart.locator('[data-year="2026"][data-count][data-rank][data-component]').evaluateAll(nodes=>nodes.map(node=>({
  component:node.getAttribute('data-component'),
  count:Number(node.getAttribute('data-count')),
  rank:Number(node.getAttribute('data-rank')),
 })));
 expect(new Set(latest.map(point=>point.component)).size).toBe(7);
 latest.sort((a,b)=>a.rank-b.rank);
 expect(latest.map(point=>point.rank)).toEqual([1,2,3,4,5,6,7]);
 expect(latest.map(point=>point.count)).toEqual(latest.map(point=>point.count).sort((a,b)=>b-a));
 expect(latest.reduce((total,point)=>total+point.count,0)).toBe(99);
 await expect(page.getByRole('table').getByRole('link',{name:'2026',exact:true})).toHaveAttribute('href','/papers/cse-2026-gs-i');

 const economy=page.getByRole('group',{name:'Highlight a component'}).getByRole('button',{name:/Economy/});
 await expect(economy).toHaveAttribute('aria-pressed','false');
 await expect(economy).toBeEnabled();
 await economy.press('Space');
 await expect(economy).toHaveAttribute('aria-pressed','true');
 await economy.press('Space');
 await expect(economy).toHaveAttribute('aria-pressed','false');
 await page.getByRole('button',{name:'Last 5',exact:true}).click();
 await expect.poll(years).toEqual([2022,2023,2024,2025,2026]);
});

test('clicking anywhere on a rank node toggles its subject highlight',async({page})=>{
 await page.goto('/trends');
 const chart=page.getByRole('group',{name:'Component ranks by year'});
 const legend=page.getByRole('group',{name:'Highlight a component'});
 const economy=legend.getByRole('button',{name:'Economy',exact:true});
 const history=legend.getByRole('button',{name:'History',exact:true});
 const economy2017=chart.locator('[data-year="2017"][data-component="Economic and Social Development"]');
 const history2026=chart.locator('[data-year="2026"][data-component="History of India and Indian National Movement"]');
 const history2017=chart.locator('[data-year="2017"][data-component="History of India and Indian National Movement"]');
 await expect(economy).toBeEnabled();
 await expect(chart.getByRole('button')).toHaveCount(70);
 await expect(economy2017).toHaveAttribute('aria-pressed','false');
 await expect(economy2017).toHaveAttribute('tabindex','0');
 await economy2017.scrollIntoViewIfNeeded();
 const node=await economy2017.boundingBox();
 if(!node)throw new Error('The 2017 Economy node has no visible bounds');
 await page.mouse.click(node.x+5,node.y+node.height/2);
 await expect(economy).toHaveAttribute('aria-pressed','true');
 await expect(economy2017).toHaveAttribute('aria-pressed','true');
 await expect(chart.locator('.trends-rank-line[data-muted]')).toHaveCount(6);

 await history2026.click();
 await expect(history).toHaveAttribute('aria-pressed','true');
 await expect(history2017).toHaveAttribute('aria-pressed','true');
 await expect(economy).toHaveAttribute('aria-pressed','false');
 await history2017.click();
 await expect(history).toHaveAttribute('aria-pressed','false');
 await expect(chart.locator('.trends-rank-line[data-muted]')).toHaveCount(0);

 await economy2017.press('Enter');
 await expect(economy).toHaveAttribute('aria-pressed','true');
 await economy2017.press('Space');
 await expect(economy).toHaveAttribute('aria-pressed','false');
});

test.describe('trends on a touch phone',()=>{
 test.use({viewport:{width:412,height:847},deviceScaleFactor:2.625,isMobile:true,hasTouch:true,serviceWorkers:'block'});

 test('the ranking chart scrolls horizontally without widening the page',async({page})=>{
  await page.goto('/trends');
  const chartRegion=page.getByRole('region',{name:'Annual ranking chart'});
  const chart=chartRegion.getByRole('group',{name:'Component ranks by year'});
  await expect(chart).toBeVisible();
  const scrolling=await chartRegion.evaluate(region=>{
   region.scrollLeft=region.scrollWidth;
   return {overflow:region.scrollWidth>region.clientWidth,position:region.scrollLeft};
  });
  expect(scrolling.overflow).toBe(true);
  expect(scrolling.position).toBeGreaterThan(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);

  const economy=page.getByRole('group',{name:'Highlight a component'}).getByRole('button',{name:/Economy/});
  await expect(economy).toBeEnabled();
  expect((await economy.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await economy.tap();
  await expect(economy).toHaveAttribute('aria-pressed','true');
  const history=chart.locator('[data-year="2026"][data-component="History of India and Indian National Movement"]');
  expect((await history.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await history.tap();
  await expect(history).toHaveAttribute('aria-pressed','true');
  await expect(economy).toHaveAttribute('aria-pressed','false');
  await expect(page.getByRole('group',{name:'Highlight a component'}).getByRole('button',{name:'History',exact:true})).toHaveAttribute('aria-pressed','true');
 });

 test('CSAT chart shows full topic names clear of rank numbers and count circles',async({page})=>{
  await page.goto('/trends?exam=CSE&view=cse-csat');
  await expect(page.getByRole('heading',{name:'CSE · GS Paper II / CSAT'})).toBeVisible();
  const chart=page.getByRole('group',{name:'Component ranks by year'});
  const names=[
   'Basic Numeracy',
   'Comprehension and Communication',
   'Data Interpretation',
   'Decision Making and Problem Solving',
   'General Mental Ability',
   'Logical Reasoning and Analytical Ability',
  ];
  await expect(page.getByRole('button',{name:'Comprehension and Communication',exact:true})).toBeEnabled();
  await page.evaluate(()=>document.fonts.ready);
  const topics=await chart.evaluate(svg=>{
   const rankNumbers=[...svg.querySelectorAll('.trends-rank-axis > g > text')];
   const fitsLabel=(label:Element)=>{
    const slot=label.getBoundingClientRect();
    const text=document.createRange();
    text.selectNodeContents(label.querySelector('span')??label);
    const bounds=text.getBoundingClientRect();
    return bounds.width>0&&bounds.left>=slot.left-1&&bounds.right<=slot.right+1&&bounds.top>=slot.top-1&&bounds.bottom<=slot.bottom+1;
   };
   return [...svg.querySelectorAll('.trends-rank-series')].map(series=>{
    const [left,right]=series.querySelectorAll('.trends-rank-label');
    const points=series.querySelectorAll('[data-year][data-rank]');
    const first=points[0],last=points[points.length-1];
    const rank=rankNumbers[Number(first.getAttribute('data-rank'))-1].getBoundingClientRect();
    const leftLabel=left.getBoundingClientRect(),rightLabel=right.getBoundingClientRect();
    const firstCount=first.querySelector('circle')!.getBoundingClientRect();
    const lastCount=last.querySelector('circle')!.getBoundingClientRect();
    const change=series.querySelector('.trends-rank-change')!.getBoundingClientRect();
    return {
     leftName:left.textContent?.trim(),rightName:right.textContent?.trim(),
     leftFits:fitsLabel(left),rightFits:fitsLabel(right),
     rankGap:leftLabel.left-rank.right,
     firstCountGap:firstCount.left-leftLabel.right,
     lastCountGap:rightLabel.left-lastCount.right,
     changeGap:change.left-rightLabel.right,
    };
   });
  });
  expect(topics.map(topic=>topic.leftName).sort()).toEqual(names);
  expect(topics.map(topic=>topic.rightName).sort()).toEqual(names);
  for(const topic of topics){
   expect(topic.leftFits,topic.leftName+' fits in first label').toBe(true);
   expect(topic.rightFits,topic.rightName+' fits in last label').toBe(true);
   expect(topic.rankGap,topic.leftName+' and rank number').toBeGreaterThan(4);
   expect(topic.firstCountGap,topic.leftName+' and first count circle').toBeGreaterThan(4);
   expect(topic.lastCountGap,topic.rightName+' and last count circle').toBeGreaterThan(4);
   expect(topic.changeGap,topic.rightName+' and rank change').toBeGreaterThan(4);
  }
 });
});
