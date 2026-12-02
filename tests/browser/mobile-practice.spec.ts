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

test("a thematic test keeps the question and controls usable at 412px", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 840 });
  await page.goto("/prepare/CSE");
  const library = page.locator(".scope-library-browser");
  await library.getByRole("button", { name: "Select topics", exact: true }).tap();
  await library.getByRole("checkbox", { name: /^(Indian and World )?Geography$/ }).tap();
  await page.locator(".scope-mobile-bar").getByRole("button", { name: /Finalise test/ }).tap();
  const setup = page.getByRole("dialog", { name: "Finalise test" });
  await setup.getByRole("button", { name: "10", exact: true }).tap();
  const created = page.waitForResponse(response => response.url().endsWith("/api/practice-snapshots") && response.status() === 201);
  await setup.getByRole("button", { name: /Start test/ }).tap();
  const { questions: [firstQuestion] } = (await (await created).json()) as PracticeSnapshot;
  await expect(page.locator(".question-origin").first()).toHaveText(
    `First appeared: ${firstQuestion.exam} · ${firstQuestion.paper} · ${firstQuestion.year} · Q${firstQuestion.questionNumber}`,
  );

  const nav = page.getByRole("navigation", { name: "Question navigation" });
  const prompt = page.locator(".practice-prompt");
  const pagePosition = page.locator(".practice-compact-progress");
  const questions = nav.getByRole("button", { name: "Questions", exact: true });
  const next = nav.getByRole("button", { name: "Next →", exact: true });
  const header = page.locator(".practice-header-shell");
  await expect(pagePosition).toHaveText("Q 1 / 10");
  await expect(page.getByRole("button", { name: "Show all numbers", exact: true })).toHaveCount(0);
  await expect(prompt).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(next).toBeInViewport();
  await expect.poll(async () => (await nav.boundingBox())!.y + (await nav.boundingBox())!.height).toBeLessThanOrEqual(841);
  await questions.tap();
  const sheet = page.getByRole("dialog", { name: "Questions", exact: true });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(questions).toBeFocused();
  await next.tap();
  await expect(pagePosition).toHaveText("Q 2 / 10");
  await expect(prompt).toBeFocused();
  expect((await prompt.boundingBox())!.y).toBeGreaterThanOrEqual((await header.boundingBox())!.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(412);
});

test("source numbers, collapsed text sizes and reflowed prompts fit phone, tablet and desktop", async ({page, request}) => {
  const snapshot = await originalPaper(request, "CSE:paper:2024");
  const index = snapshot.questions.findIndex(question => question.id === "cse-2024-gs-i-14");
  expect(index).toBeGreaterThanOrEqual(0);
  await openAttempt(page, snapshot, index);
  const source = page.locator(".question-origin").first();
  const prompt = page.locator(".practice-prompt");
  const trigger = page.getByRole("button", {name:"Text size", exact:true});
  const panel = page.getByRole("group", {name:"Question text size"});
  await expect(source).toHaveText("First appeared: CSE · GS-I · 2024 · Q14");
  await expect(prompt.locator("p").first()).toContainText("which of the following statements is/are correct?");
  await expect(prompt.locator(".paper-statement")).toHaveCount(2);
  await expect(prompt.locator(".paper-statement").last()).toContainText("is absent at the equator.");
  for (const width of [320, 768, 1024, 1600]) {
    await page.setViewportSize({width, height:900});
    await expect(trigger).toBeInViewport();
    await expect(panel).toBeHidden();
    await trigger.tap();
    await expect(panel).toBeVisible();
    const bounds = await panel.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await trigger.tap();
  await expect(panel).toBeVisible();
  await source.tap();
  await expect(panel).toBeHidden();
  await trigger.tap();
  await panel.getByRole("button",{name:"Large question text"}).tap();
  await expect(panel).toBeHidden();
  await expect(page.locator(".practice-question")).toHaveClass(/reading-large/);
  await page.reload();
  await expect(page.locator(".practice-question")).toHaveClass(/reading-large/);
  await expect(panel).toBeHidden();
});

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
  await expect(page.getByText("Figure supplied with the original question", { exact: true })).toHaveCount(0);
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
