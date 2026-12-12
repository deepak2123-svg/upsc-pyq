import {createHash} from 'node:crypto';
import {expect,test} from '@playwright/test';
import paper from '../../content/nda-2018-ii-official-paper.json' with {type:'json'};
import type {PreparationInventory} from '../../lib/preparation-catalog';

test('NDA II 2018 loads all 150 original questions and every source figure', async ({ page }) => {
  await page.goto('/papers/nda-2018-ii-gat');
  for (const name of ['Full GAT · 150', 'English · 50', 'Science · 44', 'GS · 56']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  }
  await page.getByRole('checkbox', { name: 'Use the 150-minute GAT time limit' }).check();
  const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/practice-snapshots'
    && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Start 150-question test →' }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const snapshot = await response.json();
  expect(snapshot.recipe).toEqual({ version: 5, paperKeys: ['NDA:II:GAT:2018'],
    count: 'all', order: 'newest', durationMinutes: 150 });
  expect(snapshot.questions.map((question: { id: string; questionNumber: number }) => [question.id, question.questionNumber]))
    .toEqual(paper.questions.map(question => [question.id, question.questionNumber]));
  expect(snapshot.questions[15]).toMatchObject({ options: { B: 'was very sad', C: 'was rather angry' } });
  expect(snapshot.questions[15]).not.toHaveProperty('answer');
  for (const question of paper.questions.filter(question => question.requiresFigure)) {
    const asset = await page.request.get(question.figureKey!);
    expect(asset.status()).toBe(200);
    expect(createHash('sha256').update(await asset.body()).digest('hex')).toBe(question.source.figureSha256);
  }
  await expect(page).toHaveURL(/\/practice\//);
});

test('NDA II 2018 links to the original booklet, final key and paper bank', async ({ page }) => {
  const response = await page.goto('/papers/nda-2018-ii-gat');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'NDA II 2018 · GAT' })).toBeVisible();
  await page.getByText('Source and answer evidence', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Original bilingual booklet' }))
    .toHaveAttribute('href', paper.questions[0].source.originalPdfUrl);
  await expect(page.getByRole('link', { name: 'Archived UPSC answer key' }))
    .toHaveAttribute('href', paper.evidence.issuerArchiveUrl);
  const key = await page.request.get(paper.evidence.asset);
  expect(key.status()).toBe(200);
  expect(createHash('sha256').update(await key.body()).digest('hex')).toBe(paper.evidence.sha256);
  await page.getByRole('link', { name: '← Practice official papers', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Paper bank', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /NDA II · GAT 2018, 150 questions/ }).click();
  await expect(page.getByRole('button', { name: 'Start selected paper →', exact: true })).toBeEnabled();
});

test('NDA II 2018 print keeps all restored content and the original key', async ({ page }, testInfo) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.goto('/papers/nda-2018-ii-gat');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Offline - PDF paper', exact: true }).click();
  const print = await popup;
  await expect(print.getByRole('button', { name: 'Print / Save as PDF', exact: true })).toBeEnabled();
  const questions = print.locator('.print-question');
  await expect(questions).toHaveCount(150);
  const at = (number: number) => questions.nth(number - 1);
  await expect(at(16)).toContainText('and a rocking chair.');
  await expect(at(16).locator('[data-option-key="B"]')).toContainText('was very sad');
  await expect(at(16).locator('[data-option-key="C"]')).toContainText('was rather angry');
  await expect(at(21)).toContainText('she’s only eighteen.');
  await expect(at(42)).toContainText('Bold rocks near at hand');
  await expect(at(46)).toContainText('Her main task is to [50] eggs.');
  await expect(at(50).locator('[data-option-key="A"]')).toHaveText(/lay$/);
  await expect(at(73)).toContainText('Itanagar');
  await expect(at(109)).toContainText('from 8 s to 12 s?');
  await expect(at(116).getByRole('columnheader', { name: 'Headquarters' })).toBeVisible();
  const printedNumbers = await questions.locator('.print-question-meta strong').allTextContents();
  expect(printedNumbers).toEqual(paper.questions.map(question => `Question ${question.questionNumber}`));
  await expect(print.locator('.print-option-list [data-option-key]')).toHaveCount(600);
  for (const number of [88, 93, 109, 111]) {
    const image = at(number).locator('img');
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  const key = await print.locator('.print-answer-key tbody tr').evaluateAll(rows => rows.flatMap(row => {
    const cells = Array.from(row.querySelectorAll('td'), cell => cell.textContent?.trim() ?? '');
    return [[Number(cells[0]), cells[1]], [Number(cells[3]), cells[4]]] as [number, string][];
  }));
  expect(new Map(key)).toEqual(new Map(paper.questions.map(question => [question.questionNumber, question.answer])));
  await print.pdf({ path: testInfo.outputPath('nda-2018-ii-gat.pdf'), format: 'A4', printBackground: true });
});

test.describe('NDA II 2018 thematic regressions on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  const regressions = [
    { number: 73, query: 'Itanagar Imphal Agartala Aizawl', leaf: 'Rotation and Time', view: 'nda-gs', tag: 'Static' },
    { number: 75, query: 'Shikari Devi Bhadra Simlipal', leaf: 'Sanctuaries', view: 'nda-gs', tag: 'Static' },
    { number: 116, query: 'Jabalpur Gorakhpur Bilaspur Hajipur', leaf: 'Road and rail networks', view: 'nda-gs', tag: 'Static' },
    { number: 122, query: 'circular coil magnetic induction', leaf: 'Magnetism', view: 'nda-science', tag: 'Static' },
    { number: 143, query: 'Composite Water Management Index', leaf: 'Environmental reports and indices', view: 'nda-gs', tag: 'Event-based' },
  ];

  for (const { number, query, leaf, view, tag } of regressions) {
    test(`Q${number} opens ${leaf} with the exact source membership`, async ({ page }) => {
      await page.goto('/?' + new URLSearchParams({ q: query, exam: 'NDA' }));
      const card = page.locator('.pyq-search-card').filter({ hasText: `NDA 2018 · II · Q${number}` });
      await expect(card).toBeVisible();
      const link = card.getByRole('link', { name: `Open ${leaf} in the NDA syllabus`, exact: true });
      const destination = await link.getAttribute('href');
      expect(destination).toContain(`view=${view}`);
      const scopeId = new URL(destination!, page.url()).searchParams.get('scope');
      const response = await page.request.get('/api/pyqs/inventory?preparationExam=NDA');
      expect(response.status()).toBe(200);
      const inventory: PreparationInventory = await response.json();
      const ids = inventory.nodes.find(node => node.id === scopeId)?.questionIdsByExam?.NDA ?? [];
      const questionId = paper.questions[number - 1].id;
      expect(ids).toContain(questionId);

      await link.tap();
      await expect(page.locator('.scope-cards-heading h3')).toHaveText(leaf);
      const sources = page.getByRole('group', { name: 'Included exam sources', exact: true });
      for (const exam of ['CSE', 'CAPF', 'CDS', 'NDA']) {
        const source = sources.getByRole('button', { name: new RegExp(`^${exam},`) });
        if (exam === 'NDA') await expect(source).toBeEnabled();
        if (await source.isEnabled() && (await source.getAttribute('aria-pressed') === 'true') !== (exam === 'NDA')) {
          await source.tap();
        }
      }
      await expect(page.locator('.scope-cards-heading > div > span').first()).toHaveText(`${ids.length.toLocaleString('en-IN')} MCQs`);
      await page.getByRole('button', { name: 'Add entire folder', exact: true }).tap();
      await page.locator('.scope-mobile-bar').getByRole('button', { name: 'Finalise test →', exact: true }).tap();
      const dialog = page.getByRole('dialog', { name: 'Finalise test' });
      await dialog.getByRole('button', { name: 'All', exact: true }).tap();
      const created = page.waitForResponse(res => new URL(res.url()).pathname === '/api/practice-snapshots'
        && res.request().method() === 'POST');
      await dialog.getByRole('button', { name: 'Start test →', exact: true }).tap();
      const attempt = await created;
      expect(attempt.status()).toBe(201);
      const snapshot = await attempt.json();
      expect(snapshot.classificationRevision).toMatch(/^thematic-[a-f0-9]{20}$/);
      expect(snapshot.matchingCount).toBe(ids.length);
      expect(snapshot.questions.map((question: { id: string }) => question.id).sort()).toEqual([...ids].sort());
      const index = snapshot.questions.findIndex((question: { id: string }) => question.id === questionId);
      expect(snapshot.questions[index]).toMatchObject({ exam: 'NDA', year: 2018, paper: 'II', questionNumber: number, subtopic: leaf,
        classification: { revision: 'nda-2018-ii-gat-thematic-v1', tag } });
      await expect(page).toHaveURL(/\/practice\//);
      if (index > 0) await page.goto(`/practice/${snapshot.id}?q=${index}`);
      await expect(page.locator('.question-subject-badge')).toHaveText(snapshot.questions[index].subject);
      await expect(page.locator('.question-topic-badge')).toHaveText(snapshot.questions[index].topic);
    });
  }
});
