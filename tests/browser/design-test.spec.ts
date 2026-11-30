import { expect, test, type Page } from "@playwright/test";
import type { PracticeRecipeV6, PracticeSnapshot } from "../../lib/practice-types";

type CustomSnapshot = PracticeSnapshot & {
  recipe: PracticeRecipeV6;
  topicAllocations: NonNullable<PracticeSnapshot["topicAllocations"]>;
};

const geography = "(?:Indian and World )?Geography";
const history = "History(?: of India and Indian National Movement)?";
const designPath = "/design-test?exam=CSE&view=cse-gs";

const designLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Design your own test", exact: true });

async function confirmPaper(page: Page) {
  await expect(page.getByRole("heading", { name: "Confirm the paper", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "CSE", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "GS Paper I", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Confirm paper", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Build your question mix", exact: true })).toBeVisible();
}

async function addTopic(page: Page, search: string, name: string) {
  const picker = page.getByRole("dialog", { name: "Add topics", exact: true });
  if (!await picker.isVisible()) {
    await page.getByRole("button", { name: "Add topics", exact: true }).click();
  }
  await picker.getByRole("searchbox", { name: "Search syllabus", exact: true }).fill(search);
  await picker.getByRole("button", { name: new RegExp(`^Add ${name}$`) }).click();
}

const topicCount = (page: Page, name: string) => page.getByLabel(new RegExp(`^Questions from ${name}$`));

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
  test.use({ viewport: { width: 412, height: 840 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });

  test("the library leads to a confirmed paper and exact topic counts survive review, reload and retake", async ({ page }) => {
    await page.goto("/prepare/CSE", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: "Design your own test", exact: true })).toHaveCount(1);
    await expect(designLink(page)).toBeVisible();
    await designLink(page).click();
    await expect(page).toHaveURL(/\/design-test\?exam=CSE&view=cse-gs$/);
    await confirmPaper(page);

    await addTopic(page, "Geography", geography);
    await addTopic(page, "History", history);
    const picker = page.getByRole("dialog", { name: "Add topics", exact: true });
    if (await picker.isVisible()) await page.keyboard.press("Escape");
    await topicCount(page, geography).fill("3");
    await topicCount(page, history).fill("2");
    const review = page.getByRole("button", { name: "Continue to review", exact: true });
    await review.click();
    await expect(page.getByRole("heading", { name: "Review your test", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(topicCount(page, geography)).toHaveValue("3");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(topicCount(page, geography)).toHaveValue("3");
    await expect(topicCount(page, history)).toHaveValue("2");

    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 760, height: 350 }, { width: 412, height: 840 }]) {
      await page.setViewportSize(viewport);
      await expect(review).toBeInViewport();
      expect((await review.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    await review.click();
    const created = snapshotResponse(page);
    await page.getByRole("button", { name: "Start test", exact: true }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const snapshot = await response.json() as CustomSnapshot;
    verifyAllocation(snapshot, [3, 2]);
    const compatibleSources = snapshot.recipe.taxonomyVersion.includes(":prelims-pdf-v1")
      ? ["CDS", "CSE", "NDA"]
      : ["CAPF", "CDS", "CSE", "NDA"];
    expect(snapshot.recipe.sources.slice().sort()).toEqual(compatibleSources);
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
    await expect(page.getByRole("alert")).toContainText("The syllabus has changed.");
    await page.getByRole("button", { name: "Review saved mix", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Build your question mix", exact: true })).toBeVisible();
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
    await expect(page.getByRole("heading", { name: "Confirm the paper", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "GS Paper II / CSAT", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
});

test("a shared year range and exact topic count carry through to the printable paper", async ({ page, context }) => {
  await context.addInitScript(() => { window.print = () => undefined; });
  await page.goto(designPath, { waitUntil: "domcontentloaded" });
  await confirmPaper(page);
  await addTopic(page, "Geography", geography);
  const picker = page.getByRole("dialog", { name: "Add topics", exact: true });
  if (await picker.isVisible()) await page.keyboard.press("Escape");
  await topicCount(page, geography).fill("2");
  await page.getByText(/^Years and sources/).click();
  await page.getByRole("button", { name: "Year range", exact: true }).click();
  await page.getByRole("combobox", { name: "From year", exact: true }).selectOption("2024");
  await page.getByRole("combobox", { name: "To year", exact: true }).selectOption("2024");
  await page.getByRole("group", { name: "Exam sources", exact: true }).getByRole("button", { name: "CSE", exact: true }).click();
  const review = page.getByRole("button", { name: "Continue to review", exact: true });
  await topicCount(page, geography).fill("999");
  await expect(review).toBeDisabled();
  await expect(topicCount(page, geography)).toHaveValue("999");
  await topicCount(page, geography).fill("2");
  await review.click();
  const created = snapshotResponse(page);
  const printed = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Print / Save as PDF", exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const snapshot = await response.json() as CustomSnapshot;
  verifyAllocation(snapshot, [2]);
  expect(snapshot.recipe.years).toEqual([2024]);
  expect(snapshot.recipe.sources).not.toContain("CSE");
  expect(snapshot.questions.every(question => question.year === 2024)).toBe(true);
  expect(snapshot.questions.every(question => question.exam !== "CSE")).toBe(true);
  const paper = await printed;
  await expect(paper).toHaveURL(new RegExp(`/practice/${snapshot.id}/print$`));
  await expect(paper.getByRole("button", { name: "Print / Save as PDF", exact: true })).toBeEnabled();
  await expect(paper.locator(".print-question")).toHaveCount(2);
});

test("NDA Mathematics and the whole GAT keep independent question mixes", async ({ page }) => {
  await page.goto(designPath, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "NDA", exact: true }).click();
  const allGat = page.getByRole("button", { name: "GAT · All sections", exact: true });
  const confirm = page.getByRole("button", { name: "Confirm paper", exact: true });
  const back = page.getByRole("button", { name: "Back", exact: true });
  const picker = page.getByRole("dialog", { name: "Add topics", exact: true });
  await allGat.click();
  await expect(allGat).toHaveAttribute("aria-pressed", "true");
  await confirm.click();
  await addTopic(page, "English", "English");
  await picker.getByRole("button", { name: "Done", exact: true }).click();
  await topicCount(page, "English").fill("2");

  await back.click();
  await page.getByRole("button", { name: "Mathematics", exact: true }).click();
  await confirm.click();
  await addTopic(page, "Mathematics", "Mathematics");
  await picker.getByRole("button", { name: "Done", exact: true }).click();
  await expect(topicCount(page, "English")).toHaveCount(0);
  await topicCount(page, "Mathematics").fill("1");

  await back.click();
  await allGat.click();
  await confirm.click();
  await expect(topicCount(page, "English")).toHaveValue("2");
  await expect(topicCount(page, "Mathematics")).toHaveCount(0);
});
