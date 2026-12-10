import { expect, test } from '@playwright/test';

test('search and whole-paper practice work without newer Chromium array and object methods', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Array.prototype, 'toSorted');
    Reflect.deleteProperty(Array.prototype, 'at');
    Reflect.deleteProperty(Object, 'hasOwn');
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  const search = page.getByRole('search');
  await search.getByRole('searchbox', { name: 'PYQ term' }).fill('HBrO₄');
  await search.getByRole('button', { name: 'Search PYQs' }).click();
  const result = page.locator('.pyq-search-card');
  await expect(result).toBeVisible();
  await result.getByRole('radio', { name: 'B: HOBr', exact: true }).click();
  await expect(result.getByRole('status').getByText('Correct', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Practice Official Papers', exact: true }).first().click();
  await page.getByRole('button', { name: 'NDA I · Mathematics 2014, 120 questions, not selected', exact: true }).click();
  await page.getByRole('button', { name: 'Start selected paper →' }).click();
  await expect(page).toHaveURL(/\/practice\/[\w-]+$/);
  const firstAnswer = page.getByRole('group', { name: 'Answer options' }).getByRole('button').first();
  await firstAnswer.click();
  await expect(firstAnswer).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(firstAnswer).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and view results', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Answer sheet', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('shows a useful paper launch error when browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('Storage blocked', 'SecurityError'); },
    });
  });
  await page.goto('/papers/nda-2014-i-mathematics');
  const start = page.getByRole('button', { name: 'Start 120-question test →', exact: true });
  await start.click();
  await expect(page.getByRole('alert')).toContainText('Allow browser storage');
  await expect(start).toBeEnabled();
});
