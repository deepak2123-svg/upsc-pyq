import {createHash} from 'node:crypto';
import {expect,test} from '@playwright/test';
import paper from '../../content/nda-2018-i-official-paper.json' with {type:'json'};

test('The paper bank starts the same complete NDA I 2018 original', async ({ page }) => {
  await page.goto('/papers');
  await page.getByRole('button', { name: /NDA I · GAT 2018, 150 questions/ }).click();
  const creation = page.waitForResponse(res => new URL(res.url()).pathname === '/api/practice-snapshots' &&
    res.request().method() === 'POST');
  await page.getByRole('button', { name: 'Start selected paper →' }).click();
  const attempt = await creation;
  expect(attempt.status()).toBe(201);
  const snapshot = await attempt.json();
  expect(snapshot.recipe).toEqual({
    version: 5, paperKeys: ['NDA:I:GAT:2018'], count: 'all', order: 'newest', durationMinutes: null,
  });
  expect(snapshot.questions.map((question: { id: string }) => question.id)).toEqual(paper.questions.map(question => question.id));
  expect(snapshot.questions[132]).toMatchObject({ questionNumber: 133, subtopic: 'Literary sources' });
  await expect(page).toHaveURL(/\/practice\//);
});

test('NDA I 2018 opens the complete paper and GS section with their source numbering', async ({ page }) => {
  for (const [count, section] of [[150, undefined], [56, 'gs']] as const) {
    const response = await page.goto('/papers/nda-2018-i-gat');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'NDA I 2018 · GAT' })).toBeVisible();
    for (const name of ['Full GAT · 150', 'English · 50', 'Science · 44', 'GS · 56']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
    }
    if (section) await page.getByRole('button', { name: 'GS · 56' }).click();
    await page.getByRole('checkbox', { name: 'Use the 150-minute GAT time limit' }).check();
    const creation = page.waitForResponse(res => new URL(res.url()).pathname === '/api/practice-snapshots' &&
      res.request().method() === 'POST');
    await page.getByRole('button', { name: `Start ${count}-question test →` }).click();
    const attempt = await creation;
    expect(attempt.status()).toBe(201);
    const snapshot = await attempt.json();
    expect(snapshot.recipe).toMatchObject({ version: 5, paperKeys: ['NDA:I:GAT:2018'], durationMinutes: 150 });
    expect(snapshot.recipe.paperSection).toBe(section);
    expect(snapshot.matchingCount).toBe(count);
    expect(snapshot.questions.map((question: { id: string; questionNumber: number }) =>
      [question.id, question.questionNumber]))
      .toEqual(paper.questions.filter(question => !section || question.preparationScope === section)
        .map(question => [question.id, question.questionNumber]));
    expect(snapshot.questions.some((question: { questionNumber: number }) => question.questionNumber === 95)).toBe(true);
    await expect(page).toHaveURL(/\/practice\//);
  }
});

test('NDA I 2018 links to its official key and back to the paper bank', async ({ page }) => {
  const response = await page.goto('/papers/nda-2018-i-gat');
  expect(response?.status()).toBe(200);
  const header = page.locator('.original-paper-page header');
  await expect(header).toContainText('150 available / 150 source questions');
  await expect(header).toContainText('Official UPSC final key · Series A');
  await page.getByText('Source and answer evidence', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Archived UPSC answer key', exact: true }))
    .toHaveAttribute('href', paper.evidence.issuerArchiveUrl);
  await expect(page.getByRole('link', { name: 'Preserved copy', exact: true })).toHaveAttribute('href', paper.evidence.asset);
  const preservedKey = await page.request.get(paper.evidence.asset);
  expect(preservedKey.status()).toBe(200);
  expect(preservedKey.headers()['content-type']).toMatch(/^application\/pdf/);
  expect(createHash('sha256').update(await preservedKey.body()).digest('hex')).toBe(paper.evidence.sha256);
  await page.getByRole('link', { name: '← Practice official papers', exact: true }).click();
  await expect(page).toHaveURL('/papers');
  await expect(page.getByRole('heading', { name: 'Paper bank', exact: true })).toBeVisible();
});

test('NDA I 2018 print preserves the restored English sections, science choices and Series A key', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/nda-2018-i-gat');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper', exact: true }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF', exact: true })).toBeEnabled();
  const questions = print.locator('.print-question');
  await expect(questions).toHaveCount(150);
  const at = (number: number) => questions.nth(number - 1);
  await expect(at(1)).toContainText('SYNONYMS');
  await expect(at(1).locator('u')).toHaveText('sycophancy');
  await expect(at(11)).toContainText('ANTONYMS');
  await expect(at(22).locator('.paper-error-line > span').first()).toHaveText('At the');
  await expect(at(23).locator('.paper-error-line > span').first()).toHaveText('Frank Lloyd Wright');
  await expect(at(32).locator('[data-option-key="B"]')).toContainText('R S P Q');
  await expect(at(36)).toContainText('the liberties of everybody must be curtailed');
  await expect(at(42)).toContainText('Passage: see Question 41.');
  await expect(at(49)).toContainText(/Once the _+ manuscript is received/);
  await expect(at(70).locator('[data-option-key="D"]')).toContainText('Ribosome');
  await expect(at(86).locator('[data-option-key="B"]')).toContainText('sp²');
  await expect(at(134).getByRole('columnheader', { name: 'Traveller' })).toBeVisible();
  await expect(at(134).getByRole('columnheader', { name: 'Country from' })).toBeVisible();
  const printedNumbers = await questions.locator('.print-question-meta strong').allTextContents();
  expect(printedNumbers).toEqual(paper.questions.map(question => `Question ${question.questionNumber}`));
  await expect(print.locator('.print-option-list [data-option-key]')).toHaveCount(600);
  const key = await print.locator('.print-answer-key tbody tr').evaluateAll(rows =>
    rows.flatMap(row => {
      const cells = Array.from(row.querySelectorAll('td'), cell => cell.textContent?.trim() ?? '');
      return [[Number(cells[0]), cells[1]], [Number(cells[3]), cells[4]]] as [number, string][];
    }),
  );
  expect(new Map(key)).toEqual(new Map(paper.questions.map(question => [question.questionNumber, question.answer])));
  await print.pdf({ path: testInfo.outputPath('nda-2018-i-gat.pdf'), format: 'A4', printBackground: true });
});

test.describe('NDA I 2018 thematic practice on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('Q133 opens in Medieval India literary sources and appears in a fresh thematic test', async ({ page }) => {
    await page.goto('/?' + new URLSearchParams({ q: 'Vikramankadevacharita', exam: 'NDA' }));
    const result = page.locator('.pyq-search-card').filter({ hasText: 'NDA 2018 · I · Q133' });
    await expect(result).toBeVisible();
    const link = result.getByRole('link', { name: 'Open Literary sources in the NDA syllabus' });
    await expect(link).toHaveAttribute('href', /medieval-india.*view=nda-gs/);
    await link.click();
    await expect(page.locator('.scope-cards-heading h3')).toHaveText('Literary sources');

    const filters = page.getByRole('group', { name: 'Included exam sources', exact: true });
    for (const exam of ['CSE', 'CAPF', 'CDS', 'NDA']) {
      const filter = filters.getByRole('button', { name: new RegExp(`^${exam},`) });
      if (exam === 'NDA') await expect(filter).toBeEnabled();
      if (await filter.isEnabled() && (await filter.getAttribute('aria-pressed') === 'true') !== (exam === 'NDA')) {
        await filter.click();
      }
    }
    await page.getByRole('button', { name: 'Add entire folder', exact: true }).click();
    await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Finalise test' });
    await dialog.getByRole('button', { name: 'All', exact: true }).click();
    const creation = page.waitForResponse(res => new URL(res.url()).pathname === '/api/practice-snapshots' &&
      res.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Start test →', exact: true }).click();
    const response = await creation;
    expect(response.status()).toBe(201);
    const snapshot = await response.json();
    expect(snapshot.classificationRevision).toMatch(/^thematic-[a-f0-9]{20}$/);
    expect(snapshot.questions.every((question: { exam: string }) => question.exam === 'NDA')).toBe(true);
    const index = snapshot.questions.findIndex((question: { id: string }) => question.id === 'nda-2018-i-133');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(snapshot.questions[index]).toMatchObject({
      year: 2018, paper: 'I', questionNumber: 133, subtopic: 'Literary sources',
      classification: { revision: 'nda-2018-i-gat-thematic-v1', scope: 'prelims', tag: 'Static' },
    });
    await expect(page).toHaveURL(/\/practice\//);
    if (index > 0) await page.goto(`/practice/${snapshot.id}?q=${index}`);
    await expect(page.locator('.practice-question')).toContainText('Vikramankadevacharita');
  });
});
