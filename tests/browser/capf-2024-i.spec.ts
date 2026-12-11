import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2024-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; acceptedAnswers: string[] }[] };

test('a CAPF search result opens the corrected topic in its source library', async ({ page }) => {
  await page.setViewportSize({ width:390, height:844 });
  await page.goto('/?' + new URLSearchParams({q:'instruments of Monetary Policy', exam:'CAPF'}));
  const card = page.locator('.pyq-search-card').filter({hasText:'CAPF 2024 · I · Q101'});
  await card.getByText('More syllabus locations', { exact: true }).click();
  await card.locator('a[href^="/exams/CAPF?scope="]').click();
  await expect(page).toHaveURL(/\/exams\/CAPF\?scope=/);
  await expect(page.locator('.scope-cards-heading h3')).toHaveText('Liquidity instruments');
});

test('CAPF 2024 shows the archived final key, all original numbers and unscored Q82', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2024-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('124 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  await expect(source.nth(37).getByRole('table')).toContainText('Kuroshio Current');
  await expect(source.nth(91).getByRole('table')).toContainText('Suggested Reform in Civil Services Examination');
  await expect(source.nth(81)).toContainText('Dropped by UPSC · No marks');
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const q of release.questions) expect(key.get(q.questionNumber)).toBe(q.acceptedAnswers.join(' / ') || 'Dropped');
  await print.pdf({ path: testInfo.outputPath('capf-2024-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 82,/ }).click();
  await expect(page.locator('.practice-question')).toContainText('Dropped by UPSC');
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / })).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('124 scored questions');
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('0 / 248');
  await expect(page.getByRole('table', { name: 'Answer sheet' })).toContainText('Dropped by UPSC');
  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('link', { name: '2024', exact: true })).toHaveAttribute('href', '/papers/capf-2024-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(2)).toHaveText('124 / 125');
});

test.describe('CAPF source in the phone-sized NDA Maths library', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('both probability PYQs retain their CAPF source and year in one thematic test', async ({ page }) => {
    await page.goto('/?' + new URLSearchParams({ q: 'fair coin is tossed three times', exam: 'CAPF' }).toString());
    const card = page.locator('.pyq-search-card').filter({ hasText: 'CAPF 2024 · I · Q65' });
    await expect(card).toBeVisible();
    const alternatives = card.getByText('More syllabus locations', { exact: true });
    if (await alternatives.count()) await alternatives.click();
    await card.locator('a[href*="view=nda-maths"]').click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Sample spaces and events');

    const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
    const capf = sources.getByRole('button', { name: /^CAPF,/ });
    await expect(capf).toBeEnabled();
    if (await capf.getAttribute('aria-pressed') !== 'true') await capf.click();
    for (const exam of ['CSE', 'CDS', 'NDA']) {
      const other = sources.getByRole('button', { name: new RegExp(`^${exam},`) });
      if (await other.isEnabled() && await other.getAttribute('aria-pressed') === 'true') await other.click();
    }
    await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
    await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Finalise test' });
    await dialog.getByRole('button', { name: 'All', exact: true }).click();
    const created = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const { questions } = await response.json();
    expect(questions.every((question: { exam: string }) => question.exam === 'CAPF')).toBe(true);
    for (const [id, year, number] of [['capf-2022-i-43', 2022, 43], ['capf-2024-i-65', 2024, 65]]) {
      const question = questions.find((item: { id: string }) => item.id === id);
      expect(question).toMatchObject({ id, exam: 'CAPF', year, questionNumber: number, subtopic: 'Sample spaces and events' });
      expect(question).not.toHaveProperty('answer');
    }
    await expect(page).toHaveURL(/\/practice\//);
  });
});
