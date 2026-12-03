import { expect, test } from '@playwright/test';
import type {Page} from '@playwright/test';

async function changeExam(page:Page,exam:string){
 await page.getByRole('group',{name:'Preparation exam',exact:true}).getByRole('button',{name:`UPSC ${exam}`,exact:true}).click();
 await expect(page).toHaveURL(new RegExp(`/prepare/${exam}`));
}

test('target selector, separate carts, NDA branches and optional sources', async ({ page }) => {
  await page.goto('/prepare/NDA');
  await expect(page.getByRole('button', { name: 'UPSC NDA',exact:true })).toHaveAttribute('aria-pressed','true');
  const papers = page.getByRole('group', { name: 'Preparation paper', exact: true });
  await expect(papers.getByRole('button')).toHaveText(['GAT English', 'GAT GS', 'GAT Science', 'Maths']);
  await papers.getByRole('button', { name: 'GAT English', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Vocabulary', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add entire folder', exact: true })).toBeEnabled();
  await papers.getByRole('button', { name: 'GAT Science', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Physics', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
  await expect(page.locator('.test-cart-total strong')).not.toHaveText('0');
  const ndaCount = await page.locator('.test-cart-total strong').innerText();
  const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
  await expect(sources.getByRole('button', { name: /^NDA,/ })).toHaveAttribute('aria-pressed', 'true');
  await papers.getByRole('button', { name: 'GAT GS', exact: true }).click();
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
  await changeExam(page,'CSE');
  await expect(page.getByRole('heading', { name: 'CSE question library' })).toBeVisible();
  await expect(page.locator('.test-cart-total strong')).toHaveText('0');
  await changeExam(page,'NDA');
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
  await page.reload();
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
  await page.getByRole('button', { name: 'Finalise test →', exact: true }).first().click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Start test →', exact: true }).click();
  await expect(page).toHaveURL(/\/practice\//);
  await page.getByRole('link', { name: 'Exit test', exact: true }).click();
  await expect(page).toHaveURL(/\/prepare\/NDA/);
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
});

test('maths and CSAT topics stay browsable, with responsive navigation', async ({ page }) => {
  await page.goto('/prepare/NDA');
  const papers = page.getByRole('group', { name: 'Preparation paper', exact: true });
  await papers.getByRole('button', { name: 'Maths', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Pair of Straight Lines', exact: true })).toBeVisible();
  await changeExam(page,'CDS');
  await expect(papers.getByRole('button', { name: 'General Knowledge', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await changeExam(page,'CSE');
  const csat = papers.getByRole('button', { name: 'GS Paper II / CSAT', exact: true });
  await csat.click();
  await page.getByRole('button', { name: 'Open CSAT', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Data Interpretation', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(csat).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'tmp/preparation-mobile.png', fullPage: true });
});
