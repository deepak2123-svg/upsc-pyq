import { expect, test } from '@playwright/test';
import paper from '../../content/nda-2015-ii-official-paper.json' with { type: 'json' };

test('prints the restored NDA II 2015 original with its numbered answer key', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/nda-2015-ii-gat');
  await expect(page.getByRole('heading', { name: 'NDA II 2015 · GAT', exact: true })).toBeVisible();
  const popup = page.waitForEvent('popup');
  const fullPaper = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Offline - PDF paper', exact: true }).click();
  const print = await popup;
  const fullSnapshot = await (await fullPaper).json();
  expect(fullSnapshot.classificationRevision).toMatch(/^thematic-[a-f0-9]{20}$/);
  expect(fullSnapshot.questions[136].subtopic).toBe('Foreign accounts');
  await expect(print.getByRole('button', { name: 'Print / Save as PDF', exact: true })).toBeEnabled();
  const questions = print.locator('.print-question');
  await expect(questions).toHaveCount(150);
  for (const number of [1, 11, 17, 22, 27, 42]) {
    for (const line of paper.questions[number - 1].sharedContext!.promptLines) {
      await expect(questions.nth(number - 1)).toContainText(line);
    }
    await expect(questions.nth(number)).toContainText(`Instructions: see Question ${number}.`);
  }
  await expect(questions.nth(10)).toContainText('His uncle');
  await expect(questions.nth(26)).toContainText('of technology');
  await expect(questions.nth(56)).toContainText('−273 °C');
  await expect(questions.nth(74).getByRole('img')).toHaveAttribute('src', '/question-figures/nda-2015-ii-gat-q75.png');
  await expect(questions.nth(98).getByRole('img')).toHaveAttribute('src', '/question-figures/nda-2015-ii-gat-q99.png');
  await expect(questions.nth(104).locator('.katex')).toHaveCount(4);
  const rows = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), cell => cell.textContent?.trim() ?? '');
      return [[Number(cells[0]), cells[1]], [Number(cells[3]), cells[4]]] as [number, string][];
    }),
  );
  expect(new Map(rows)).toEqual(new Map(paper.questions.map(question => [question.questionNumber, question.answer])));
  await print.pdf({ path: testInfo.outputPath('nda-2015-ii-gat.pdf'), format: 'A4', printBackground: true });
  await print.close();

  await page.getByRole('button', { name: 'English · 50', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start 50-question test →', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Science · 50', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start 50-question test →', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'GS · 50', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start 50-question test →', exact: true })).toBeEnabled();

  await page.getByRole('button', { name: 'Science · 50', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Use the 150-minute GAT time limit', exact: true }).check();
  const timedScience = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Start 50-question test →', exact: true }).click();
  const response = await timedScience;
  expect(response.status()).toBe(201);
  const snapshot = await response.json();
  expect(snapshot.recipe.durationMinutes).toBe(150);
  expect(snapshot.questions.map((question: { id: string }) => question.id))
    .toEqual(paper.questions.filter(question => question.preparationScope === 'science').map(question => question.id));
  expect(snapshot.questions.find((question: { questionNumber: number }) => question.questionNumber === 99)?.subject)
    .toBe('Science & Technology');
  await expect(page).toHaveURL(/\/practice\//);
});

test.describe('NDA II 2015 thematic placement on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('places Q137 with foreign accounts from search through practice', async ({ page }) => {
    const params = new URLSearchParams({ q: 'Abdur Razzaq Samarqandi', exam: 'NDA' });
    await page.goto('/?' + params);
    const result = page.locator('.pyq-search-card').filter({ hasText: 'NDA 2015 · II · Q137' });
    await expect(result).toBeVisible();
    const more = result.getByText('More syllabus locations', { exact: true });
    if (await more.count()) await more.click();
    const link = result.getByRole('link', { name: 'Open Foreign accounts in the NDA syllabus' });
    await expect(link).toHaveAttribute('href', /view=nda-gs/);
    await expect(result.getByText('Sessions and procedures', { exact: true })).toHaveCount(0);
    await link.click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Foreign accounts');

    const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
    for (const exam of ['CSE', 'CAPF', 'CDS', 'NDA']) {
      const source = sources.getByRole('button', { name: new RegExp(`^${exam},`) });
      if (exam === 'NDA') await expect(source).toBeEnabled();
      if (await source.isEnabled() && (await source.getAttribute('aria-pressed') === 'true') !== (exam === 'NDA')) {
        await source.click();
      }
    }
    await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
    await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Finalise test' });
    await dialog.getByRole('button', { name: 'All', exact: true }).click();
    const created = page.waitForResponse(response => response.url().endsWith('/api/practice-snapshots') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const { id, questions, taxonomyVersion, classificationRevision } = await response.json();
    expect(taxonomyVersion).toEqual(expect.any(String));
    expect(classificationRevision).toMatch(/^thematic-[a-f0-9]{20}$/);
    expect(questions.every((question: { exam: string }) => question.exam === 'NDA')).toBe(true);
    const index = questions.findIndex((question: { id: string }) => question.id === 'nda-2015-ii-137');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(questions[index]).toMatchObject({
      exam: 'NDA', year: 2015, paper: 'II', questionNumber: 137, subtopic: 'Foreign accounts',
      classification: { revision: 'nda-2015-ii-gat-thematic-v1', scope: 'prelims', tag: 'Static' },
    });
    expect(questions[index]).not.toHaveProperty('answer');
    await expect(page).toHaveURL(/\/practice\//);
    if (index > 0) await page.goto(`/practice/${id}?q=${index}`);
    await expect(page.locator('.practice-question')).toContainText('Abdur Razzaq Samarqandi');
  });
});
