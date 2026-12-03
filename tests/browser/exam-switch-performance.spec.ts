import {expect,test} from '@playwright/test';

test.use({serviceWorkers:'block'});

test('exam destinations prefetch on intent and preserve separate carts',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const backgroundDownloads:string[]=[];
 page.on('request',request=>{
  const path=new URL(request.url()).pathname;
  if(path==='/.rsc'||path==='/trends.rsc'||path.startsWith('/prepare/')&&path.endsWith('.rsc'))backgroundDownloads.push(path);
 });
 await page.goto('/prepare/NDA');
 const picker=page.getByRole('button',{name:'Change preparation selection',exact:true});
 const exams=page.getByRole('group',{name:'Preparing for',exact:true});
 const cse=exams.getByRole('button',{name:'UPSC CSE',exact:true});
 await expect(picker).toBeEnabled();
 // The old idle timers prefetched both unselected exams within 2.4 seconds.
 await page.waitForTimeout(2800);
 expect(backgroundDownloads).toEqual([]);
 await picker.click();
 await page.getByRole('group',{name:'GAT section',exact:true}).getByRole('button',{name:'Science',exact:true}).click();
 await page.getByRole('button',{name:'Add entire folder',exact:true}).click();
 const count=await page.locator('.test-cart-total strong').innerText();expect(Number(count.replaceAll(',',''))).toBeGreaterThan(0);
 await picker.click();
 const prefetch=page.waitForResponse(response=>response.url().includes('/prepare/CSE.rsc'));
 await cse.hover();
 await prefetch;
 expect(backgroundDownloads).toEqual(['/prepare/CSE.rsc']);
 await expect(page).toHaveURL(/\/prepare\/NDA/);
 await cse.click();
 await expect(page.getByRole('heading',{name:'CSE question library'})).toBeVisible();
 await expect(page.locator('.test-cart-total strong')).toHaveText('0');
 await picker.click();
 await exams.getByRole('button',{name:'UPSC NDA',exact:true}).click();
 await expect(page.locator('.test-cart-total strong')).toHaveText(count);
 await page.reload();await expect(page.locator('.test-cart-total strong')).toHaveText(count);
 expect(errors).toEqual([]);
});

test('slow navigation announces the target immediately with Save-Data active',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true,effectiveType:'4g'}}));
 let requests=0;
 await page.route('**/prepare/CSE.rsc*',async route=>{requests++;await new Promise(resolve=>setTimeout(resolve,700));await route.continue();});
 await page.goto('/prepare/NDA');
 await page.getByRole('button',{name:'Change preparation selection',exact:true}).click();
 const cse=page.getByRole('group',{name:'Preparing for',exact:true}).getByRole('button',{name:'UPSC CSE',exact:true});
 await expect(cse).toBeEnabled();
 await cse.hover();
 await page.waitForTimeout(300);
 expect(requests).toBe(0);
 await cse.click();
 await expect(page.getByRole('region',{name:'Preparation exam and paper'}).getByRole('status')).toHaveText('Switching to UPSC CSE…');
 await expect(cse).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('heading',{name:'CSE question library'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Change preparation selection',exact:true})).toBeEnabled();
});
