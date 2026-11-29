import {expect,test} from '@playwright/test';

test('compact setup keeps sources explicit, validates timing and starts the selected online test',async({page},testInfo)=>{
 await page.goto('/library');
 const browser=page.locator('.scope-library-browser');
 await browser.getByRole('button',{name:'Add to test: Geography',exact:true}).click();
 await page.locator('.scope-test-summary').getByRole('button',{name:'Finalise test →',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Finalise test',exact:true});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('group',{name:'Selected topics'})).toContainText('Geography');
 expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(521);
 const sources=dialog.locator('.compact-source');
 await expect(sources).toHaveCount(4);
 const cse=sources.filter({hasText:'CSE'});
 await expect(cse).toHaveAttribute('aria-pressed','true');
 const enabledBackground=await cse.evaluate(el=>getComputedStyle(el).backgroundColor);
 await cse.click();
 await expect(cse).toContainText('Excluded');
 expect(await cse.evaluate(el=>getComputedStyle(el).filter)).toBe('grayscale(1)');
 expect(await cse.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe(enabledBackground);
 for(const exam of ['CAPF','CDS','NDA'])await sources.filter({hasText:exam}).click();
 await expect(dialog.getByRole('button',{name:'Start test →',exact:true})).toBeDisabled();
 await cse.click();
 const questions=dialog.getByRole('group',{name:'Questions',exact:true});
 await expect(questions.getByRole('button')).toHaveText(['10','20','Custom','All']);
 const customCount=questions.getByRole('spinbutton',{name:'Custom question count',exact:true});
 await expect(customCount).toBeHidden();
 await questions.getByRole('button',{name:'Custom',exact:true}).click();
 await expect(customCount).toBeFocused();
 await customCount.pressSequentially('104');
 await expect(customCount).toHaveValue('104');
 await expect(dialog.locator('.compact-setup-footer')).toContainText('104');
 await customCount.fill('10000');
 await expect(customCount).toHaveAttribute('aria-invalid','true');
 await expect(dialog.getByRole('button',{name:'Start test →',exact:true})).toBeDisabled();
 await questions.getByRole('button',{name:'10',exact:true}).click();
 await expect(customCount).toBeHidden();
 await dialog.getByLabel('Time limit',{exact:true}).selectOption('custom');
 await dialog.getByLabel('Custom minutes',{exact:true}).fill('0');
 await expect(dialog.getByRole('button',{name:'Start test →',exact:true})).toBeDisabled();
 await dialog.getByLabel('Custom minutes',{exact:true}).fill('15');
 await dialog.getByRole('button',{name:'Offline - PDF paper',exact:true}).click();
 await dialog.getByLabel('Answer key',{exact:true}).selectOption('yes');
 await dialog.getByRole('button',{name:'Online test',exact:true}).click();
 await page.screenshot({path:testInfo.outputPath('compact-setup-desktop.png')});
 await page.setViewportSize({width:390,height:844});
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath('compact-setup-mobile.png')});
 const created=page.waitForResponse(r=>r.url().endsWith('/api/practice-snapshots')&&r.request().method()==='POST');
 await dialog.getByRole('button',{name:'Start test →',exact:true}).click();
 const snapshot=await(await created).json();
 expect(snapshot.questions).toHaveLength(10);
 expect(snapshot.questions.every((q:{exam:string})=>q.exam==='CSE')).toBe(true);
 expect(snapshot.recipe.durationMinutes).toBe(15);
 await expect(page.locator('.question-heading')).toContainText('Question 1 of 10');
});

test.describe('phone setup',()=>{
 test.use({viewport:{width:320,height:568},isMobile:true,hasTouch:true});

 test('keeps All in reach on phones and updates its count with sources and subjects',async({page},testInfo)=>{
  await page.goto('/library');
  const browser=page.locator('.scope-library-browser');
  await browser.getByRole('button',{name:'Add to test: Geography',exact:true}).tap();
  await browser.getByRole('button',{name:'Add to test: History',exact:true}).tap();
  const historyCount=Number(await browser.locator('[data-scope-id="subject:history"]').getAttribute('data-available-count'));
  expect(historyCount).toBeGreaterThan(0);
  await page.locator('.scope-mobile-bar').getByRole('button',{name:'Finalise test →',exact:true}).tap();

  const dialog=page.getByRole('dialog',{name:'Finalise test',exact:true});
  const topics=dialog.getByRole('group',{name:'Selected topics'});
  const questions=dialog.getByRole('group',{name:'Questions',exact:true});
  const start=dialog.getByRole('button',{name:'Start test →',exact:true});
  await expect(topics.getByRole('button',{name:'Remove Geography',exact:true})).toBeVisible();
  await expect(topics.getByRole('button',{name:'Remove History',exact:true})).toBeVisible();
  await expect(questions.getByRole('button')).toHaveText(['10','20','Custom','All']);
  await page.screenshot({path:testInfo.outputPath('compact-setup-320-topics.png')});
  for(const button of await questions.getByRole('button').all()){
   const box=await button.boundingBox();
   expect(box?.height).toBeGreaterThanOrEqual(44);
   expect(box?.width).toBeGreaterThanOrEqual(44);
   expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
  await questions.getByRole('button',{name:'Custom',exact:true}).tap();
  const customCount=questions.getByRole('spinbutton',{name:'Custom question count',exact:true});
  await expect(customCount).toHaveAttribute('inputmode','numeric');
  await customCount.pressSequentially('104');
  await expect(customCount).toHaveValue('104');
  await expect(start).toBeInViewport();
  expect(await dialog.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({path:testInfo.outputPath('compact-setup-320.png')});

  await page.setViewportSize({width:900,height:350});
  await expect(dialog).toHaveCSS('position','fixed');
  await expect(start).toBeInViewport();
  const landscapeStart=await start.boundingBox();
  expect(landscapeStart!.y+landscapeStart!.height).toBeLessThanOrEqual(350);
  await page.setViewportSize({width:320,height:568});

  const all = questions.getByRole('button', { name: 'All', exact: true });
  await all.tap();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(customCount).toBeHidden();
  const available = dialog.locator('.compact-setup-heading p');
  const selectedCount = dialog.locator('.compact-setup-footer strong');
  const fullCount = Number((await available.innerText()).replace(/\D/g, ''));
  const cse = dialog.locator('.compact-source').filter({ hasText: /^CSE/ });
  const cseCount = Number((await cse.locator('span').innerText()).replace(/\D/g, ''));
  expect(cseCount).toBeGreaterThan(0);
  await expect(selectedCount).toHaveText(fullCount.toLocaleString('en-IN'));
  await cse.tap();
  await expect(selectedCount).toHaveText((fullCount - cseCount).toLocaleString('en-IN'));
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await cse.tap();

  await questions.getByRole('button', { name: 'Custom', exact: true }).tap();
  await expect(customCount).toHaveValue(String(fullCount));
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await cse.tap();
  await expect(customCount).toHaveValue(String(fullCount));
  await expect(customCount).toHaveAttribute('aria-invalid', 'true');
  await expect(start).toBeDisabled();
  await cse.tap();
  await all.tap();

  await topics.getByRole('button',{name:'Remove Geography',exact:true}).tap();
  await expect(topics.getByRole('button',{name:'Remove Geography',exact:true})).toHaveCount(0);
  await expect(topics.getByRole('button',{name:'Remove History',exact:true})).toBeVisible();
  await expect(dialog.getByText(`${historyCount.toLocaleString('en-IN')} available MCQs`,{exact:true})).toBeVisible();
  await expect(selectedCount).toHaveText(historyCount.toLocaleString('en-IN'));
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await topics.getByRole('button',{name:'Remove History',exact:true}).tap();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('0 available MCQs',{exact:true})).toBeVisible();
  await expect(start).toBeDisabled();
  await dialog.getByRole('button',{name:'Close test setup',exact:true}).tap();
  await expect(page.locator('.scope-mobile-bar')).toContainText('0 MCQs');
 });
});
