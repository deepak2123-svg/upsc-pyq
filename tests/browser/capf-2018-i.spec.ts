import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2018-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; acceptedAnswers: string[] }[] };

test('CAPF 2018 shows the archived final key, all original numbers and unscored Q41, Q92, Q108 and Q124', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2018-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('121 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(26).getByRole('table')).toContainText('Cockpit Country');
  for (const index of [16, 18, 54]) await expect(source.nth(index).getByRole('img')).toBeVisible();
  for (const index of [40, 91, 107, 123]) await expect(source.nth(index)).toContainText('Dropped by UPSC · No marks');
  await expect(print.getByText(/The following eight/)).toHaveCount(1);
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const q of release.questions) expect(key.get(q.questionNumber)).toBe(q.acceptedAnswers.join(' / ') || 'Dropped');
  await print.evaluate(() => document.fonts.ready);
  await print.pdf({ path: testInfo.outputPath('capf-2018-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 41,/ }).click();
  await expect(page.locator('.practice-question')).toContainText('Dropped by UPSC');
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / })).toHaveAttribute('aria-pressed','true');
  await palette.getByRole('button', { name: /^Question 55,/ }).click();
  await expect(page.locator('.practice-question').getByRole('img', { name: /Equilateral triangle ABC/ })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.practice-question').getByRole('img', { name: /Equilateral triangle ABC/ })).toBeVisible();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('121 scored questions');
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('0 / 242');
  await expect(page.getByRole('table', { name: 'Answer sheet' })).toContainText('Dropped by UPSC');
  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('link', { name: '2018', exact: true })).toHaveAttribute('href', '/papers/capf-2018-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(8)).toHaveText('121 / 125');
});

test.describe('CAPF questions in phone-sized NDA Mathematics practice', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('includes the CAPF three-set problem through its NDA syllabus link', async ({ page }) => {
    const params = new URLSearchParams({ q: 'students passed in Mathematics', exam: 'CAPF' });
    await page.goto('/?' + params);
    const card = page.locator('.pyq-search-card').filter({ hasText: 'CAPF 2018 · I · Q18' });
    await expect(card).toBeVisible();
    const more = card.getByText('More syllabus locations', { exact: true });
    if (await more.count()) await more.click();
    const nda = card.locator('a[href*="view=nda-maths"]');
    await expect(nda).toBeVisible();
    await nda.click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Sets and Venn diagrams');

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
    const request = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await request;
    expect(response.status()).toBe(201);
    const { id, questions, taxonomyVersion, classificationRevision, recipe } = await response.json();
    expect(taxonomyVersion).toEqual(expect.any(String));
    expect(taxonomyVersion).toBe(recipe.taxonomyVersion);
    expect(classificationRevision).toMatch(/^thematic-[a-f0-9]{20}$/);
    expect(questions.every((question: { exam: string }) => question.exam === 'CAPF')).toBe(true);
    const index = questions.findIndex((question: { id: string }) => question.id === 'capf-2018-i-18');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(questions[index]).toMatchObject({ exam: 'CAPF', year: 2018, questionNumber: 18, subtopic: 'Sets and Venn diagrams',
      classification: { revision: 'capf-2018-i-thematic-v1', scope: 'prelims', tag: 'Static' } });
    expect(questions[index]).not.toHaveProperty('answer');
    await expect(page).toHaveURL(/\/practice\//);
    if (index > 0) await page.goto(`/practice/${id}?q=${index}`);
    await expect(page.locator('.practice-question')).toContainText('53% students passed in Mathematics');
  });
});
