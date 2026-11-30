import { expect, test } from '@playwright/test';
import type {Page} from '@playwright/test';

async function openSelector(page:Page){
 const change=page.getByRole('button',{name:'Change preparation selection',exact:true});
 await change.click();
 await expect(page.getByRole('group',{name:'Preparing for',exact:true})).toBeVisible();
}
async function changeExam(page:Page,exam:string){
 await openSelector(page);
 await page.getByRole('group',{name:'Preparing for',exact:true}).getByRole('button',{name:`UPSC ${exam}`,exact:true}).click();
 await expect(page).toHaveURL(new RegExp(`/prepare/${exam}`));
}

test('target selector, separate carts, NDA branches and optional sources', async ({ page }) => {
  await page.goto('/prepare/NDA');
  await openSelector(page);
  await expect(page.getByRole('group', { name: 'Preparing for', exact: true })
    .getByRole('button', { name: 'UPSC NDA', exact: true })).toHaveAttribute('aria-pressed','true');
  const gat = page.getByRole('group', { name: 'GAT section', exact: true });
  await expect(gat.getByRole('button')).toHaveText(['English', 'GS', 'Science']);
  await gat.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Vocabulary', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add entire folder', exact: true })).toBeEnabled();
  await openSelector(page);
  await gat.getByRole('button', { name: 'Science', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Physics', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
  await expect(page.locator('.test-cart-total strong')).not.toHaveText('0');
  const ndaCount = await page.locator('.test-cart-total strong').innerText();
  await openSelector(page);
  await gat.getByRole('button', { name: 'GS', exact: true }).click();
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
  await changeExam(page,'CSE');
  await expect(page.getByRole('heading', { name: 'CSE question library' })).toBeVisible();
  await expect(page.locator('.test-cart-total strong')).toHaveText('0');
  await changeExam(page,'NDA');
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
  await page.reload();
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
  await page.locator('.scope-test-summary').getByRole('button', { name: 'Finalise test →', exact: true }).click();
  const setup = page.getByRole('dialog', { name: 'Finalise test' });
  const sources = setup.getByRole('group', { name: /^Exam sources/ });
  const nda = sources.getByRole('button', { name: /^NDA ·/ });
  await expect(nda).toHaveAttribute('aria-pressed', 'true');
  const cse = sources.getByRole('button', { name: /^CSE ·/ });
  await expect(cse).toHaveAttribute('aria-pressed', 'false');
  await expect(cse).toBeDisabled();
  await nda.click();
  await expect(setup.getByText('0 available MCQs', { exact: true })).toBeVisible();
  await nda.click();
  await setup.getByRole('button', { name: 'Custom', exact: true }).click();
  await setup.getByRole('spinbutton', { name: 'Custom question count' }).fill(ndaCount.replaceAll(',', ''));
  await setup.getByRole('button', { name: 'Start test →', exact: true }).click();
  await expect(page).toHaveURL(/\/practice\//);
  await page.getByRole('link', { name: 'Exit test', exact: true }).click();
  await expect(page).toHaveURL(/\/prepare\/NDA/);
  await expect(page.locator('.test-cart-total strong')).toHaveText(ndaCount);
});

test('empty maths and CSAT topics stay browsable, with responsive navigation', async ({ page }, testInfo) => {
  await page.goto('/prepare/NDA');
  const change = page.getByRole('button', { name: 'Change preparation selection', exact: true });
  await change.click();
  await page.keyboard.press('Escape');
  await expect(change).toHaveAttribute('aria-expanded', 'false');
  await expect(change).toBeFocused();
  await openSelector(page);
  await page.getByRole('group', { name: 'Paper', exact: true }).getByRole('button', { name: 'Mathematics', exact: true }).click();
  const mathematics = page.getByRole('region', { name: 'Mathematics chapters', exact: true });
  await expect(mathematics.getByRole('button', { name: 'Open Functions, Limits, Continuity and Differentiability', exact: true })).toBeVisible();
  await mathematics.getByRole('button', { name: 'Open Pair of Straight Lines', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pair of Straight Lines', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add entire folder', exact: true })).toBeDisabled();
  await changeExam(page,'CDS');
  await openSelector(page);
  await expect(page.getByText('OTA: English + General Knowledge. Mathematics: IMA / INA / AFA.')).toBeVisible();
  await page.getByRole('group', { name: 'Preparing for', exact: true })
    .getByRole('button', { name: 'UPSC CSE', exact: true }).click();
  await expect(page).toHaveURL(/\/prepare\/CSE/);
  await openSelector(page);
  await page.getByRole('button', { name: 'GS Paper II / CSAT', exact: true }).click();
  await page.getByRole('button', { name: 'Open CSAT', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Data Interpretation', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(change).toBeHidden();
  const exams = page.getByRole('group', { name: 'Preparation exam', exact: true });
  const papers = page.getByRole('group', { name: 'Preparation paper', exact: true });
  await expect(exams.getByRole('button', { name: 'UPSC CSE', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(papers.getByRole('button', { name: 'GS Paper II / CSAT', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await papers.getByRole('button', { name: 'GS Paper I', exact: true }).click();
  await expect(papers.getByRole('button', { name: 'GS Paper I', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Open Geography', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('preparation-mobile.png'), fullPage: true });
});
