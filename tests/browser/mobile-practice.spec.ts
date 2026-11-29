import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type { LocalAttempt, PracticeSnapshot } from "../../lib/practice-types";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function originalPaper(request: APIRequestContext, paperKey: string) {
  const response = await request.post("/api/practice-snapshots", {
    data: { version: 5, paperKeys: [paperKey], count: "all", order: "newest", durationMinutes: 20 },
  });
  expect(response.status()).toBe(201);
  return await response.json() as PracticeSnapshot;
}

async function openAttempt(page: Page, snapshot: PracticeSnapshot, currentIndex = 0) {
  const startedAt = new Date().toISOString();
  const attempt: LocalAttempt = {
    id: snapshot.id, snapshot, currentIndex, answers: {}, feedback: {}, status: "in_progress",
    startedAt, updatedAt: startedAt, elapsedSeconds: 0, timingMode: "wall_clock",
    deadlineAt: new Date(Date.now() + 20 * 60_000).toISOString(), returnPath: "/papers",
  };
  await page.goto("/papers");
  await page.evaluate(async (value) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("upscpuraan-pyq", 2);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("attempts", { keyPath: "id" }).createIndex("by-updated", "updatedAt");
        request.result.createObjectStore("bookmarks", { keyPath: "questionId" }).createIndex("by-saved", "savedAt");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("attempts", "readwrite");
      transaction.objectStore("attempts").put(value);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  }, attempt);
  await page.goto(`/practice/${snapshot.id}`);
  await expect(page.locator(".practice-prompt")).toBeInViewport();
}

test("a long timed paper supports mobile progress, bookmarks and focused question jumps", async ({ page, request }) => {
  const snapshot = await originalPaper(request, "NDA:II:GAT:2018");
  expect(snapshot.questions).toHaveLength(150);
  const gradingCalls: string[] = [];
  page.on("request", req => {
    if (/\/api\/practice\/(grade|check)$/.test(req.url())) gradingCalls.push(req.url());
  });
  await openAttempt(page, snapshot);
  const paletteTrigger = page.getByRole("button", { name: "Questions", exact: true });
  const sheet = page.getByRole("dialog", { name: "Questions", exact: true });
  const progress = page.locator(".practice-compact-progress");
  await expect(progress).toHaveText("Q 1 / 150");
  await expect(page.locator(".practice-paper-title")).toBeHidden();
  await expect(page.locator(".practice-compact-paper-title")).toHaveText("NDA · GAT II · 2018");
  await expect(page.locator(".practice-position-track")).toBeVisible();
  const anchors = await page.locator(".practice-topbar").evaluate(topbar =>
    [".practice-topbar > a", ".practice-compact-context", ".practice-topbar-actions"].map(selector => {
      const rect = topbar.querySelector(selector)!.getBoundingClientRect();
      return rect.top + rect.height / 2;
    }));
  expect(Math.max(...anchors) - Math.min(...anchors)).toBeLessThan(2);
  await expect(paletteTrigger).toBeInViewport();
  await expect(page.getByLabel(/^Time remaining/)).toBeVisible();
  await page.getByRole("group", { name: "Answer options" }).getByRole("button").first().tap();
  const bookmark = page.getByRole("button", { name: "Bookmark", exact: true });
  await bookmark.tap();
  await expect(bookmark).toHaveAttribute("aria-pressed", "true");
  await paletteTrigger.tap();
  await expect(sheet.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await sheet.getByRole("button", { name: "Bookmarked", exact: true }).tap();
  await expect(sheet.getByRole("button", { name: /^Question \d+,/ })).toHaveCount(1);
  await expect(sheet.getByRole("button", { name: "Question 1, answered, bookmarked" })).toBeVisible();
  await sheet.getByRole("button", { name: "Unanswered", exact: true }).tap();
  await expect(sheet.getByRole("button", { name: /^Question \d+,/ })).toHaveCount(149);
  const last = sheet.getByRole("button", { name: "Question 150, not answered" });
  expect((await last.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await last.tap();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".practice-prompt")).toBeFocused();
  await expect(progress).toHaveText("Q 150 / 150");
  await expect(page.getByRole("button", { name: "Submit test", exact: true })).toBeInViewport();
  await expect(page).toHaveURL(/\?q=149$/);
  await page.reload();
  await expect(progress).toHaveText("Q 150 / 150");
  await paletteTrigger.tap();
  await expect(sheet.getByRole("button", { name: "Question 150, not answered" })).toBeInViewport();
  await sheet.getByRole("button", { name: "Bookmarked", exact: true }).tap();
  await sheet.getByRole("button", { name: "Question 1, answered, bookmarked" }).tap();
  await expect(page.getByRole("group", { name: "Answer options" }).getByRole("button").first()).toHaveAttribute("aria-pressed", "true");

  const finish = page.getByRole("button", { name: "Finish", exact: true });
  await finish.tap();
  const confirmation = page.getByRole("dialog", { name: "Finish this test?" });
  await expect(confirmation.getByRole("button", { name: "Continue test" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(finish).toBeFocused();
  expect(gradingCalls).toEqual([]);

  for (const width of [320, 959, 960, 1024, 1179, 1180]) {
    await page.setViewportSize({ width, height: width === 320 ? 620 : 700 });
    await page.evaluate(() => window.scrollTo(0, 0));
    if (width < 1180) {
      await expect(paletteTrigger).toBeInViewport();
      await expect(page.getByRole("complementary", { name: "Question palette" })).toBeHidden();
    } else {
      await expect(paletteTrigger).toBeHidden();
      await expect(progress).toBeHidden();
      await expect(page.getByRole("complementary", { name: "Question palette" })).toBeInViewport();
    }
    await expect(page.locator(".practice-prompt")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("original matching tables reflow on a phone and figures open in a keyboard-friendly viewer", async ({ page, request }) => {
  const railway = await originalPaper(request, "NDA:II:GAT:2018");
  const railwayIndex = railway.questions.findIndex(question => question.questionNumber === 116);
  expect(railwayIndex).toBeGreaterThanOrEqual(0);
  await openAttempt(page, railway, railwayIndex);
  const matching = page.getByRole("table", { name: "Items to match between List I and List II" });
  await expect(matching).toContainText("Jabalpur");
  await expect(matching.getByRole("columnheader")).toHaveCount(2);
  await expect.poll(() => matching.evaluate(table => {
    const region = table.parentElement!;
    return region.scrollWidth - region.clientWidth;
  })).toBeLessThanOrEqual(1);

  const figures = await originalPaper(request, "NDA:I:GAT:2026");
  const figureIndex = figures.questions.findIndex(question => question.questionNumber === 73 && question.figure);
  expect(figureIndex).toBeGreaterThanOrEqual(0);
  await openAttempt(page, figures, figureIndex);
  const enlarge = page.getByRole("button", { name: "Enlarge figure", exact: true });
  await enlarge.tap();
  const viewer = page.getByRole("dialog", { name: "Question figure", exact: true });
  const canvas = viewer.getByRole("region", { name: "Question figure viewer", exact: true });
  await expect(viewer.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await viewer.getByRole("button", { name: "Zoom in", exact: true }).tap();
  expect(await canvas.evaluate(region => region.scrollWidth)).toBeGreaterThan(await canvas.evaluate(region => region.clientWidth));
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(enlarge).toBeFocused();
});

test("large text and wide formulas stay reachable in a short landscape practice", async ({ page, request }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const snapshot = await originalPaper(request, "NDA:I:GAT:2026");
  snapshot.questions = [{
    ...snapshot.questions[0],
    promptLines: ["Evaluate this expression.", "\\[" + "123456789+".repeat(12) + "12\\]"],
  }];
  await openAttempt(page, snapshot);
  await page.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
  const formula = page.getByRole("region", { name: "Formula, scroll to see the full expression" });
  await formula.focus();
  await expect(formula).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => formula.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(568);

  await page.getByRole("button", { name: "Questions", exact: true }).tap();
  const sheet = page.getByRole("dialog", { name: "Questions", exact: true });
  await expect(sheet.getByRole("button", { name: "Close", exact: true })).toBeInViewport();
  await sheet.getByRole("button", { name: "Question 1, not answered", exact: true }).tap();
  await expect(page.locator(".practice-prompt")).toBeFocused();
  const geometry = await page.evaluate(() => ({
    headingBottom: document.querySelector(".practice-header-shell")!.getBoundingClientRect().bottom,
    promptTop: document.querySelector(".practice-prompt")!.getBoundingClientRect().top,
  }));
  expect(geometry.promptTop).toBeGreaterThanOrEqual(geometry.headingBottom);
});

test("the flattened Barchan question uses the same two lists in practice, review, search and print", async ({ page, request }, testInfo) => {
  const original = await originalPaper(request, "NDA:II:GAT:2014");
  const question = original.questions.find(item => item.id === "nda-2014-ii-75")!;
  expect(question.promptLines.join(" ")).toContain("Barkhan");
  const snapshot = { ...original, questions: [question] };
  await page.setViewportSize({ width: 320, height: 568 });
  await openAttempt(page, snapshot);

  const matching = page.getByRole("table", { name: "Items to match between List I and List II" });
  await expect(matching.getByRole("columnheader")).toHaveText([/Geographical feature/, /Type of geographic process/]);
  await expect(matching.locator("td:first-child")).toHaveText([/A\.Cirque/, /B\.Yardang/, /C\.Barchan/, /D\.Drumlin/]);
  await expect(matching.locator("td:nth-child(2)")).toHaveText([
    "1.Erosional feature of wind", "2.Depositional feature of glacier",
    "3.Depositional feature of wind", "4.Erosional feature of glacier",
  ]);
  await expect(page.getByText("The original paper spells Barchan as “Barkhan”.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(await matching.evaluate(table => table.scrollWidth)).toBeLessThanOrEqual(await matching.evaluate(table => table.clientWidth + 1));
  await page.screenshot({ path: testInfo.outputPath("barchan-practice-320.png"), fullPage: true });

  await page.getByRole("group", { name: "Answer options" }).getByRole("button").first().tap();
  await page.getByRole("button", { name: "Finish", exact: true }).tap();
  await page.getByRole("button", { name: "Finish and view results" }).tap();
  await page.getByRole("button", { name: "Review question 1", exact: true }).tap();
  await expect(matching).toContainText("Barchan");
  await expect(matching.getByRole("columnheader")).toHaveCount(2);
  await expect.poll(() => matching.evaluate(table => getComputedStyle(table.tHead!).position)).toBe("static");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.goto("/?q=Barchan&exam=NDA");
  const card = page.getByRole("article").filter({ hasText: "NDA 2014 · II · Q75" });
  await expect(card.getByRole("table")).toContainText("Barchan");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.addInitScript(() => { window.print = () => undefined; });
  await page.evaluate(value => sessionStorage.setItem(`upsc-pyq-print:${value.id}`, JSON.stringify({ snapshot: value, includeAnswerKey: true })), snapshot);
  await page.goto(`/practice/${snapshot.id}/print`);
  await expect(matching).toContainText("Barchan");
  await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeEnabled();
});

test("search displays the restored CDS map as List II and can enlarge it", async ({ page }) => {
  await page.goto("/?q=guinea+canaries&exam=CDS");
  const card = page.getByRole("article").filter({ hasText: "CDS 2015 · 1 · Q10" });
  const left = card.getByRole("region", { name: /^List I$/ });
  const right = card.getByRole("region", { name: /^List II$/ });
  await expect(left.getByRole("listitem")).toHaveCount(4);
  await expect(right.getByText("Location in Map")).toBeVisible();
  const image = right.getByRole("img", { name: /Original CDS 2015 world map/ });
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  await right.getByRole("button", { name: "Enlarge figure" }).tap();
  await expect(page.getByRole("dialog", { name: "Question figure" })).toBeVisible();
});
