import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 412, height: 847 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });

test('startup preloads only the interface font and loads the reading font for questions', async ({ page }) => {
  const fontPreloads = page.locator('head link[rel="preload"][as="font"]');
  const requestedFonts = new Set<string>();
  page.on('request', request => {
    if (request.resourceType() === 'font') requestedFonts.add(new URL(request.url()).pathname);
  });

  await page.goto('/design-test');
  await expect(page.getByRole('heading', { name: 'Design your own test' })).toBeVisible();
  await expect(fontPreloads).toHaveCount(1);
  const interfaceFont = await fontPreloads.getAttribute('href');
  expect(interfaceFont).toMatch(/^\/fonts\/inter-.*\.woff2$/);
  await page.evaluate(() => document.fonts.ready);
  expect(requestedFonts).toContain(interfaceFont);
  expect([...requestedFonts].some(path => path.includes('source-serif-4'))).toBe(false);

  await page.goto('/?q=monsoon');
  await expect(fontPreloads).toHaveCount(1);
  await expect.poll(() => page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some(face => face.family === 'Source Serif 4' && face.status === 'loaded');
  })).toBe(true);
});
