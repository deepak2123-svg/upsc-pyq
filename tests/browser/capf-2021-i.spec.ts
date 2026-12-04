import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2021-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; answer: string }[] };

test('CAPF 2021 preserves all scored questions and the original clock figure', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2021-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('125 scored / 125 printed', { exact: false })).toBeVisible();

  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(61).getByRole('table')).toContainText('Fold Mountain');
  await expect(source.nth(18).getByRole('img')).toBeVisible();
  expect(await source.nth(18).getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(150);
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const question of release.questions) expect(key.get(question.questionNumber)).toBe(question.answer);
  await print.pdf({ path: testInfo.outputPath('capf-2021-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 19,/ }).click();
  const prompt = page.locator('.practice-question');
  const image = prompt.getByRole('img', { name: /short hand/ });
  await expect(image).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(image).toBeVisible();
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^D / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^D / })).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('2 / 250');
  await page.getByRole('button', { name: 'Review question 19' }).click();
  await expect(page.locator('.result-answer-detail-row').getByRole('img', { name: /short hand/ })).toBeVisible();

  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('link', { name: '2021', exact: true })).toHaveAttribute('href', '/papers/capf-2021-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(5)).toHaveText('125 / 125');
});

test.describe('CAPF source in phone-sized CSAT practice', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('opens the mirror-clock question from search with its original figure', async ({ page }) => {
    const params = new URLSearchParams({ q: 'image of a clock in a plane mirror', exam: 'CAPF' });
    await page.goto('/?' + params);
    const card = page.locator('.pyq-search-card').filter({ hasText: 'CAPF 2021 · I · Q19' });
    await expect(card).toBeVisible();
    const locations = card.getByText('More syllabus locations', { exact: true });
    if (await locations.count()) await locations.click();
    await card.locator('a[href*="view=cse-csat"]').click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Mirror and water images');

    const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
    for (const exam of ['CAPF', 'CSE', 'CDS', 'NDA']) {
      const source = sources.getByRole('button', { name: new RegExp(`^${exam},`) });
      if (exam === 'CAPF') await expect(source).toBeEnabled();
      if (await source.isEnabled() && (await source.getAttribute('aria-pressed') === 'true') !== (exam === 'CAPF')) {
        await source.click();
      }
    }
    await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
    await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Finalise test' });
    await dialog.getByRole('button', { name: 'All', exact: true }).click();
    const opened = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await opened;
    expect(response.status()).toBe(201);
    const { id, questions } = await response.json();
    expect(questions.every((question: { exam: string }) => question.exam === 'CAPF')).toBe(true);
    const index = questions.findIndex((question: { id: string }) => question.id === 'capf-2021-i-19');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(questions[index]).toMatchObject({ exam: 'CAPF', year: 2021, questionNumber: 19, subtopic: 'Mirror and water images',
      figure: { src: '/question-figures/capf-2021-i-q19-clock.png', after: 'The following figure shows the image of a clock in a plane mirror :' } });
    expect(questions[index]).not.toHaveProperty('answer');
    await expect(page).toHaveURL(/\/practice\//);
    if (index > 0) await page.goto(`/practice/${id}?q=${index}`);
    const figure = page.locator('.practice-question').getByRole('img', { name: /short hand/ });
    await expect(figure).toBeVisible();
    await expect.poll(() => figure.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(150);
  });
});
