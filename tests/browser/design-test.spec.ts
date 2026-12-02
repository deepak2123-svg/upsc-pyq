import { expect, test, type Locator, type Page } from "@playwright/test";
import type { PracticeRecipeV6, PracticeSnapshot } from "../../lib/practice-types";

type CustomSnapshot = PracticeSnapshot & {
  recipe: PracticeRecipeV6;
  topicAllocations: NonNullable<PracticeSnapshot["topicAllocations"]>;
};

const geography = "(?:Indian and World )?Geography";
const history = "History(?: of India and Indian National Movement)?";
const designPath = "/design-test?exam=CSE&view=cse-gs";

const designLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Design your own test", exact: true });

const paper = (page: Page) => page.getByRole("combobox", { name: "Paper", exact: true });
const mix = (page: Page) => page.getByRole("button", { name: /^Mix(?:,|$)/ });
const reviewButton = (page: Page) => page.getByRole("button", { name: "Preview test", exact: true });

async function chooseExam(page: Page, exam: "CSE" | "CDS" | "NDA", viewId: string) {
  await expect(page.getByRole("heading", { name: "Choose your exam" })).toBeVisible();
  await expect(paper(page)).toHaveCount(0);
  await page.getByRole("button", { name: new RegExp(`^UPSC ${exam}(?:\\s|$)`) }).click();
  await expect(paper(page)).toHaveValue(viewId);
}

async function showTopics(page: Page) {
  const topics = page.getByRole("button", { name: "Topics", exact: true });
  if (await topics.isVisible()) {
    await topics.click();
  }
}

const addTopic = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^Add ${name}$`) });
const topicCount = (page: Page, name: string) => page.getByRole("slider", { name: new RegExp(`^${name} question count$`) });

async function setCount(page: Page, name: string, count: number) {
  const slider = topicCount(page, name);
  await slider.press("Home");
  const floor = Number(await slider.inputValue());
  for (let value = floor; value < count; value++) await slider.press("ArrowRight");
  await expect(slider).toHaveValue(String(count));
}

async function showMix(page: Page) {
  if (await page.evaluate(() => matchMedia("(max-width: 640px)").matches)) await mix(page).click();
}

function snapshotResponse(page: Page) {
  return page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/practice-snapshots" && response.request().method() === "POST");
}

function verifyAllocation(snapshot: CustomSnapshot, counts: number[]) {
  expect(snapshot.recipe).toMatchObject({ version: 6, preparationExam: "CSE", viewId: "cse-gs" });
  expect(snapshot.recipe.topicQuotas.map(quota => quota.count)).toEqual(counts);
  const questionIds = snapshot.questions.map(question => question.id);
  expect(questionIds).toHaveLength(counts.reduce((total, count) => total + count, 0));
  expect(new Set(questionIds).size).toBe(questionIds.length);
  const allocatedIds = snapshot.topicAllocations.flatMap(allocation => allocation.questionIds);
  expect(allocatedIds.slice().sort()).toEqual(questionIds.slice().sort());
  for (const quota of snapshot.recipe.topicQuotas) {
    const allocation = snapshot.topicAllocations.find(item => item.scopeId === quota.scopeId);
    expect(allocation?.questionIds).toHaveLength(quota.count);
  }
}

test.describe("design a test on a phone", () => {
  test.use({ viewport: { width: 412, height: 847 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, serviceWorkers: "block" });

  test("switching between Topics and Mix keeps your place in the syllabus", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(designPath, { waitUntil: "domcontentloaded" });
    await chooseExam(page, "CSE", "cse-gs");
    await page.getByRole("button", { name: new RegExp(`^Show ${geography} subtopics$`) }).tap();
    const physicalGeography = page.getByRole("button", { name: "Show Physical Geography subtopics", exact: true });
    await physicalGeography.tap();

    const oceanography = addTopic(page, "Oceanography");
    await expect(oceanography).toBeEnabled();
    await oceanography.evaluate(button => button.scrollIntoView({ block: "center", behavior: "instant" }));
    const title = page.getByRole("heading", { name: "Design your own test", exact: true });
    await expect(title).not.toBeInViewport();
    const oceanographyY = await oceanography.evaluate(button => button.getBoundingClientRect().top);
    const panels = page.getByRole("group", { name: "Workbench panels", exact: true });
    const topicsTab = panels.getByRole("button", { name: "Topics", exact: true });
    await expect(panels).toBeInViewport();

    async function tapPanel(tab: Locator) {
      await expect(tab).toBeInViewport({ ratio: 1 });
      // A coordinate tap avoids Playwright scrolling the sticky control before it clicks.
      const box = (await tab.boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }

    await oceanography.tap();
    const addedOceanography = page.getByRole("button", { name: "Added Oceanography", exact: true });
    const oceanographyShift = () => addedOceanography.evaluate((button, previousY) =>
      Math.abs(button.getBoundingClientRect().top - previousY), oceanographyY);
    await expect(addedOceanography).toBeDisabled();
    await expect.poll(oceanographyShift).toBeLessThan(4);

    await tapPanel(mix(page));
    await expect(mix(page)).toHaveAttribute("aria-pressed", "true");
    await expect(title).not.toBeInViewport();
    await expect(page.getByRole("heading", { name: "Your test", exact: true })).toBeInViewport();
    await expect(topicCount(page, "Oceanography")).toHaveValue("5");
    await setCount(page, "Oceanography", 3);

    await tapPanel(topicsTab);
    await expect(topicsTab).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Hide Physical Geography subtopics", exact: true })).toHaveAttribute("aria-expanded", "true");
    await expect.poll(oceanographyShift).toBeLessThan(4);

    await tapPanel(mix(page));
    await expect(topicCount(page, "Oceanography")).toHaveValue("3");
    await reviewButton(page).tap();
    await expect(page.getByRole("heading", { name: "Review your test" })).toBeFocused();
    await page.getByRole("button", { name: /Edit mix/ }).tap();
    await expect(mix(page)).toBeFocused();
    await expect(topicCount(page, "Oceanography")).toHaveValue("3");
    await tapPanel(topicsTab);
    await expect.poll(oceanographyShift).toBeLessThan(4);
  });

  test("the phone workbench preserves exact topic counts through review, reload and retake", async ({ page }) => {
    await page.goto("/prepare/CSE", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: "Design your own test", exact: true })).toHaveCount(1);
    await expect(designLink(page)).toBeVisible();
    await designLink(page).click();
    await expect(page).toHaveURL(/\/design-test\?exam=CSE&view=cse-gs$/);
    await chooseExam(page, "CSE", "cse-gs");
    const sources = page.getByRole("group", { name: "Question sources", exact: true });
    const compatibleSources: string[] = [];
    for (const exam of ["CSE", "CAPF", "CDS", "NDA"]) {
      const source = sources.getByRole("button", { name: exam, exact: true });
      await expect(source).toBeVisible();
      if (await source.isEnabled()) {
        await expect(source).toHaveAttribute("aria-pressed", "true");
        compatibleSources.push(exam);
      } else {
        await expect(source).toHaveAttribute("aria-pressed", "false");
      }
    }
    expect(compatibleSources.length).toBeGreaterThan(1);
    await showTopics(page);
    await addTopic(page, geography).click();
    await addTopic(page, history).click();
    await showMix(page);
    await setCount(page, geography, 3);
    await setCount(page, history, 2);
    const review = reviewButton(page);
    await review.click();
    await expect(page.getByRole("heading", { name: "Review your test", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Edit mix/ }).click();
    await showMix(page);
    await expect(topicCount(page, geography)).toHaveValue("3");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(paper(page)).toHaveValue("cse-gs");
    await showMix(page);
    await expect(topicCount(page, geography)).toHaveValue("3");
    await expect(topicCount(page, history)).toHaveValue("2");

    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 760, height: 350 }, { width: 412, height: 847 }]) {
      await page.setViewportSize(viewport);
      await expect(review).toBeInViewport();
      expect(Math.round((await review.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    await review.click();
    const created = snapshotResponse(page);
    await page.getByRole("button", { name: "Start test", exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const snapshot = await response.json() as CustomSnapshot;
    verifyAllocation(snapshot, [3, 2]);
    expect(snapshot.recipe.sources.slice().sort()).toEqual(compatibleSources.sort());
    expect(snapshot.recipe.years).toBeUndefined();
    await expect(page).toHaveURL(new RegExp(`/practice/${snapshot.id}$`), { timeout: 15_000 });
    await expect(page.locator(".practice-compact-progress")).toHaveText("Q 1 / 5");
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await page.getByRole("button", { name: "Finish and view results", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Result sheet", exact: true })).toBeVisible();
    const recreated = snapshotResponse(page);
    await page.getByRole("button", { name: "Retake selection", exact: true }).click();
    const retake = await recreated;
    expect(retake.status()).toBe(201);
    const second = await retake.json() as CustomSnapshot;
    expect(second.id).not.toBe(snapshot.id);
    expect(second.recipe).toEqual(snapshot.recipe);
    verifyAllocation(second, [3, 2]);
    await expect(page).toHaveURL(new RegExp(`/practice/${second.id}$`), { timeout: 15_000 });
    await expect(page.locator(".practice-compact-progress")).toHaveText("Q 1 / 5");

    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await page.getByRole("button", { name: "Finish and view results", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Result sheet", exact: true })).toBeVisible();
    await page.evaluate(() => {
      for (const key of Object.keys(sessionStorage).filter(key => key.startsWith("upsc-design-test:v1:"))) {
        sessionStorage.removeItem(key);
      }
    });
    await page.route("**/api/practice-snapshots", route => route.fulfill({
      status: 409,
      json: { code: "catalogue_changed", error: "The syllabus has changed. Review your saved mix." },
    }));
    const stale = snapshotResponse(page);
    await page.getByRole("button", { name: "Retake selection", exact: true }).click();
    expect((await stale).status()).toBe(409);
    await expect(page.getByRole("heading", { name: "Result sheet", exact: true })).toBeVisible();
    await expect(page.getByRole("main").getByRole("alert").filter({ hasText: "The syllabus has changed." })).toBeVisible();
    await page.getByRole("button", { name: "Review saved mix", exact: true }).click();
    await expect(paper(page)).toHaveValue("cse-gs");
    await showMix(page);
    await expect(topicCount(page, geography)).toHaveValue("3");
    await expect(topicCount(page, history)).toHaveValue("2");
  });

  test("the phone header opens the builder with the currently selected paper", async ({ page }) => {
    await page.goto("/prepare/CSE", { waitUntil: "domcontentloaded" });
    const csat = page.getByRole("group", { name: "Preparation paper", exact: true })
      .getByRole("button", { name: "GS Paper II / CSAT", exact: true });
    await csat.click();
    await expect(csat).toHaveAttribute("aria-pressed", "true");
    await expect(designLink(page)).toHaveAttribute("href", "/design-test?exam=CSE&view=cse-csat");
    await designLink(page).click();
    await expect(page).toHaveURL(/\/design-test\?exam=CSE&view=cse-csat$/);
    await chooseExam(page, "CSE", "cse-csat");
  });

  test("paper and exam controls stay usable during syllabus loading and Retry refreshes the active paper", async ({ page }) => {
    const compactInventory = (url: URL) => url.pathname === "/api/pyqs/inventory" && url.searchParams.get("format") === "compact";
    const examInventory = (url: URL, exam: string) => compactInventory(url) && url.searchParams.get("preparationExam") === exam;
    let releaseCse!: () => void;
    const heldCse = new Promise<void>(resolve => { releaseCse = resolve; });
    let completeCse!: () => void;
    const cseSettled = new Promise<void>(resolve => { completeCse = resolve; });
    let failNda = true;
    await page.route(compactInventory, async route => {
      const url = new URL(route.request().url());
      if (examInventory(url, "CSE")) {
        try {
          await heldCse;
          await route.continue();
        } finally {
          completeCse();
        }
      } else if (examInventory(url, "NDA") && url.searchParams.get("viewId") === "nda-maths" && failNda) {
        failNda = false;
        await route.abort("failed");
      } else {
        await route.continue();
      }
    });

    try {
      const cseRequest = page.waitForRequest(request => examInventory(new URL(request.url()), "CSE"));
      await page.goto(designPath, { waitUntil: "domcontentloaded" });
      await chooseExam(page, "CSE", "cse-gs");
      await cseRequest;
      const workbench = page.getByRole("main");
      await expect(workbench.getByRole("status").filter({ hasText: /Loading syllabus/i })).toBeVisible();

      await paper(page).selectOption("cse-csat");
      await expect(paper(page)).toHaveValue("cse-csat");
      await workbench.getByRole("button", { name: "Change exam", exact: true }).click();
      await chooseExam(page, "NDA", "nda-gs");
      await paper(page).selectOption("nda-maths");
      await expect(workbench.getByRole("alert").filter({ hasText: /could not load this syllabus/i })).toBeVisible();
      const refreshed = page.waitForResponse(response => {
        const url = new URL(response.url());
        return examInventory(url, "NDA") && url.searchParams.get("viewId") === "nda-maths";
      });
      await workbench.getByRole("button", { name: "Retry", exact: true }).click();
      const response = await refreshed;
      expect(new URL(response.url()).searchParams.get("refresh")).toBe("1");
      expect(response.status()).toBe(200);
      await expect(addTopic(page, "Mathematics")).toBeEnabled();
      await expect(workbench.getByRole("status").filter({ hasText: /Loading syllabus/i })).toBeHidden();

      releaseCse();
      await cseSettled;
      await expect(paper(page)).toHaveValue("nda-maths");
      await expect(addTopic(page, "Mathematics")).toBeEnabled();
      await expect(addTopic(page, geography)).toHaveCount(0);
      await expect(addTopic(page, "CSAT")).toHaveCount(0);
    } finally {
      releaseCse();
    }
  });
});

test("a shared year range and exact topic count carry through to the printable paper", async ({ page, context }) => {
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto(designPath, { waitUntil: "domcontentloaded" });
  await chooseExam(page, "CSE", "cse-gs");
  await addTopic(page, geography).click();
  await setCount(page, geography, 2);
  await page.getByRole("button", { name: "All years", exact: true }).click();
  await page.getByRole("button", { name: "Year range", exact: true }).click();
  await page.getByRole("combobox", { name: "From year", exact: true }).selectOption("2024");
  await page.getByRole("combobox", { name: "To year", exact: true }).selectOption("2024");
  const sourceButtons = page.getByRole("group", { name: "Question sources", exact: true }).getByRole("button");
  const review = reviewButton(page);
  for (const button of await sourceButtons.all()) {
    if (await button.isEnabled()) await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
  }
  await expect(review).toBeDisabled();
  const nda = page.getByRole("group", { name: "Question sources", exact: true }).getByRole("button", { name: "NDA", exact: true });
  await nda.click();
  await expect(nda).toHaveAttribute("aria-pressed", "true");
  await expect(topicCount(page, geography)).toHaveValue("2");
  await review.click();
  const created = snapshotResponse(page);
  const printed = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Print / Save as PDF", exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const snapshot = await response.json() as CustomSnapshot;
  verifyAllocation(snapshot, [2]);
  expect(snapshot.recipe.years).toEqual([2024]);
  expect(snapshot.recipe.sources).toEqual(["NDA"]);
  expect(snapshot.questions.every(question => question.year === 2024)).toBe(true);
  expect(snapshot.questions.every(question => question.exam === "NDA")).toBe(true);
  const paper = await printed;
  await expect(paper).toHaveURL(new RegExp(`/practice/${snapshot.id}/print$`));
  await expect(paper.getByRole("button", { name: "Print / Save as PDF", exact: true })).toBeEnabled();
  await expect(paper.locator(".print-question")).toHaveCount(2);
});

test("NDA Mathematics and the whole GAT keep independent question mixes", async ({ page }) => {
  await page.goto(designPath, { waitUntil: "domcontentloaded" });
  await chooseExam(page, "NDA", "nda-gs");
  await paper(page).selectOption("nda-gat");
  await addTopic(page, "English").click();
  await setCount(page, "English", 2);

  await paper(page).selectOption("nda-maths");
  await addTopic(page, "Mathematics").click();
  await expect(topicCount(page, "English")).toHaveCount(0);
  await setCount(page, "Mathematics", 1);

  await paper(page).selectOption("nda-gat");
  await expect(topicCount(page, "English")).toHaveValue("2");
  await expect(topicCount(page, "Mathematics")).toHaveCount(0);
});

test("dragging a topic to the board then dragging its question slider changes the mix", async ({ page }) => {
  await page.goto(designPath, { waitUntil: "domcontentloaded" });
  await chooseExam(page, "CSE", "cse-gs");
  const geographyBranch = page.getByRole("button", { name: new RegExp(`^(?:Show|Hide) ${geography} subtopics$`) });
  const dropTarget = page.locator(".design-target");
  await expect(dropTarget).toBeVisible();
  await geographyBranch.dragTo(dropTarget);
  const slider = topicCount(page, geography);
  await expect(slider).toHaveValue("5");
  const box = await slider.boundingBox();
  expect(box).toBeTruthy();
  const initial = Number(await slider.inputValue());
  const bar = box!;
  await page.mouse.move(bar.x + bar.width * .05, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width * .75, bar.y + bar.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(initial);

  await geographyBranch.click();
  await addTopic(page, "Physical Geography").click();
  await expect(topicCount(page, "Physical Geography")).toBeVisible();
  const board = page.locator(".design-board");
  await expect(board.getByText(new RegExp(`^Other ${geography}$`))).toBeVisible();
  await board.getByRole("button", { name: "Remove Physical Geography", exact: true }).click();
  await expect(topicCount(page, "Physical Geography")).toHaveCount(0);
  await expect(board.getByText(new RegExp(`^Other ${geography}$`))).toHaveCount(0);
});
