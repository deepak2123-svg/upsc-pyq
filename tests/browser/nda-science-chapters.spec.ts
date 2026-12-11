import {expect,test} from '@playwright/test';

test('NDA Science displays numbered chapters and subtopics without extra horizontal scrolling',async({page})=>{
 await page.goto('/prepare/NDA?view=nda-science&scope=subject%3Ascience');
 const middle=page.locator('.scope-library-browser');
 for(const [subject,count] of [['Physics',18],['Chemistry',12],['Biology',18]] as const){
  await middle.getByRole('button',{name:`Open ${subject}`,exact:true}).click();
  await expect(middle.getByText('NCERT-style chapter order · class labels omitted',{exact:true})).toBeVisible();
  await expect(page.locator('.syllabus-chapters-panel').getByRole('heading',{name:'NCERT-style chapters & topics',exact:true})).toBeVisible();
  await expect(middle.locator('.scope-card')).toHaveCount(count);
  await expect(middle.locator('.explorer-folder .scope-syllabus-number')).toHaveText(Array.from({length:count},(_,i)=>`${i+1}.`));
  if(subject==='Physics'){
   await middle.getByRole('button',{name:'Open Light and Optics',exact:true}).click();
   await expect(middle.getByRole('heading',{name:'Topics',exact:true})).toBeVisible();
   await expect(middle.locator('.explorer-folder .scope-syllabus-number')).toHaveText(
    Array.from({length:8},(_,i)=>`12.${i+1}`));
   await expect(middle.getByRole('button',{name:'Open Luminous and non-luminous objects',exact:true})).toBeVisible();
   await expect(middle.getByRole('button',{name:'Open Lasers and stimulated emission',exact:true})).toBeVisible();
   await middle.getByRole('button',{name:'Physics',exact:true}).click();
  }
  await middle.getByRole('button',{name:'Science & Technology',exact:true}).click();
 }
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'tmp/nda-science-mobile.png',fullPage:true});
});
