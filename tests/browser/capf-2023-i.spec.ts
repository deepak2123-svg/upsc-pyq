import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const release = JSON.parse(readFileSync(new URL('../../content/capf-2023-i-official-paper.json', import.meta.url), 'utf8')) as { questions: { questionNumber: number; acceptedAnswers: string[] }[] };

test('CAPF 2023 keeps shared table data and three dropped questions in the full paper', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/capf-2023-i');
  await expect(page.getByText('Archived official UPSC final key · Series A')).toBeVisible();
  await expect(page.getByText('122 scored / 125 printed', { exact: false })).toBeVisible();
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper' }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF' })).toBeEnabled();
  const source = print.locator('.print-question');
  await expect(source).toHaveCount(125);
  const table = source.nth(77).getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText(['Vowel', 'A', 'E', 'I', 'O', 'U']);
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(source.nth(78)).toContainText('see Question 78');
  await expect(source.nth(79)).toContainText('see Question 78');
  for (const number of [70, 102, 111]) {
    await expect(source.nth(number - 1)).toContainText('Dropped by UPSC · No marks');
  }
  const entries = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), element => element.textContent || '');
      return cells.length >= 6 ? [[cells[0], cells[1]], [cells[3], cells[4]]] : [[cells[0], cells[1]]];
    }),
  );
  const key = new Map(entries.map(([n, value]) => [Number(n), value.trim()]));
  expect(key.size).toBe(125);
  for (const question of release.questions) {
    expect(key.get(question.questionNumber)).toBe(question.acceptedAnswers.join(' / ') || 'Dropped');
  }
  await print.pdf({ path: testInfo.outputPath('capf-2023-paper-i.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.goto('/pyqs/CAPF/2023/capf-2023-i-79');
  await expect(page.getByRole('table', { name: 'Question table' })).toContainText('Percentage');
  await page.goto('/papers/capf-2023-i');
  await page.getByRole('button', { name: 'Start 125-question test' }).click();
  await expect(page).toHaveURL(/\/practice\/[^/]+$/);
  const palette = page.getByRole('complementary', { name: 'Question palette' });
  await palette.getByRole('button', { name: /^Question 79,/ }).click();
  await expect(page.locator('.practice-question').getByRole('table')).toContainText('Percentage');
  await palette.getByRole('button', { name: /^Question 70,/ }).click();
  await expect(page.locator('.practice-question')).toContainText('Dropped by UPSC');
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / }).click();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^C / })).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('122 scored questions');
  await page.getByRole('button', { name: 'Finish and view results' }).click();
  await expect(page.locator('.result-final-score strong')).toHaveText('0 / 244');
  await page.getByRole('button', { name: 'Review question 79' }).click();
  await expect(page.locator('.result-answer-detail-row').getByRole('table')).toContainText('Percentage');

  await page.goto('/trends?exam=CAPF');
  await expect(page.getByRole('link', { name: '2023', exact: true })).toHaveAttribute('href', '/papers/capf-2023-i');
  await expect(page.locator('.trends-table thead tr').nth(1).getByRole('columnheader').nth(3)).toHaveText('122 / 125');
});

test.describe('CAPF source in phone-sized CSAT practice', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('opens a CAPF table question from search and keeps the table in a new session', async ({ page }) => {
    await page.goto('/?' + new URLSearchParams({ q: 'Among the three vowels', exam: 'CAPF' }).toString());
    const card = page.locator('.pyq-search-card').filter({ hasText: 'CAPF 2023 · I · Q79' });
    await expect(card).toBeVisible();
    const locations = card.getByText('More syllabus locations', { exact: true });
    if (await locations.count()) await locations.click();
    await card.locator('a[href*="view=cse-csat"]').click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Tables');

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
    const opened = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await opened;
    expect(response.status()).toBe(201);
    const { questions } = await response.json();
    expect(questions.every((question: { exam: string }) => question.exam === 'CAPF')).toBe(true);
    for (const number of [79, 80]) {
      const question = questions.find((item: { id: string }) => item.id === `capf-2023-i-${number}`);
      expect(question).toMatchObject({ exam: 'CAPF', year: 2023, questionNumber: number, subtopic: 'Tables',
        sharedContext: { id: 'capf-2023-i-78-80-vowel-table' } });
      expect(question).not.toHaveProperty('answer');
    }
    await expect(page).toHaveURL(/\/practice\//);
  });
});
