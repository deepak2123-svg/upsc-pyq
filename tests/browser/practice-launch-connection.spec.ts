import { expect, test, type Page, type Route } from "@playwright/test";
import paper from "../../content/nda-2018-i-official-paper.json" with { type: "json" };
import type { LocalAttempt, PracticeRecipeV5, PracticeSnapshot } from "../../lib/practice-types";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });

const paperUrl = "/papers/nda-2018-i-gat";
const snapshotUrl = "**/api/practice-snapshots";
const gsRecipe = {
  version: 5,
  paperKeys: ["NDA:I:GAT:2018"],
  paperSection: "gs",
  count: "all",
  order: "newest",
  durationMinutes: 150,
} satisfies PracticeRecipeV5;
const gsIds = paper.questions.filter(question => question.preparationScope === "gs").map(question => question.id);

async function selectTimedGs(page: Page) {
  await page.goto(paperUrl);
  await page.getByRole("button", { name: "GS · 56", exact: true }).tap();
  await page.getByRole("checkbox", { name: "Use the 150-minute GAT time limit" }).check();
  return page.getByRole("button", { name: "Start 56-question test →", exact: true });
}

async function fulfillSnapshot(route: Route) {
  const response = await route.fetch();
  expect(response.status()).toBe(201);
  const snapshot = (await response.json()) as PracticeSnapshot;
  await route.fulfill({ response });
  return snapshot;
}

async function expectOneTimedAttempt(page: Page, snapshot: PracticeSnapshot) {
  expect(snapshot.recipe).toEqual(gsRecipe);
  expect(snapshot.matchingCount).toBe(56);
  expect(snapshot.questions.map(question => question.id)).toEqual(gsIds);
  await expect(page).toHaveURL(`/practice/${snapshot.id}`);
  await expect(page.locator(".practice-prompt")).toBeVisible();
  const attempts = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("upscpuraan-pyq", 2);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<LocalAttempt[]>((resolve, reject) => {
        const request = database.transaction("attempts").objectStore("attempts").getAll();
        request.onsuccess = () => resolve(request.result as LocalAttempt[]);
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  });
  expect(attempts).toHaveLength(1);
  const [attempt] = attempts;
  expect(attempt.id).toBe(snapshot.id);
  expect(attempt.snapshot.recipe).toEqual(gsRecipe);
  expect(attempt.snapshot.questions.map(question => question.id)).toEqual(gsIds);
  expect(attempt.timingMode).toBe("wall_clock");
  expect(Date.parse(attempt.deadlineAt!) - Date.parse(attempt.startedAt)).toBe(150 * 60_000);
}

for (const fault of ["truncated JSON", "connection reset"] as const) {
  test(`the official GS launch recovers from ${fault} and stores one timed attempt`, async ({ page }) => {
    const postedRecipes: unknown[] = [];
    let snapshot: PracticeSnapshot | undefined;
    await page.route(snapshotUrl, async route => {
      postedRecipes.push(route.request().postDataJSON());
      if (postedRecipes.length === 1) {
        if (fault === "connection reset") {
          await route.abort("connectionreset");
        } else {
          await route.fulfill({ status: 201, contentType: "application/json", body: '{"questions":[' });
        }
        return;
      }
      snapshot = await fulfillSnapshot(route);
    });

    const start = await selectTimedGs(page);
    await start.tap();
    await expect.poll(() => snapshot?.id).toBeTruthy();
    await expectOneTimedAttempt(page, snapshot!);
    expect(postedRecipes).toEqual([gsRecipe, gsRecipe]);
  });
}

test("the official GS launch retries within the timeout when the connection stalls", async ({ page }) => {
  const postedRecipes: unknown[] = [];
  let stalledRoute: Route | undefined;
  let snapshot: PracticeSnapshot | undefined;
  await page.route(snapshotUrl, async route => {
    postedRecipes.push(route.request().postDataJSON());
    if (postedRecipes.length === 1) {
      stalledRoute = route;
      return;
    }
    snapshot = await fulfillSnapshot(route);
  });

  const start = await selectTimedGs(page);
  await page.clock.install();
  try {
    await start.tap();
    await expect.poll(() => Boolean(stalledRoute)).toBe(true);
    await page.clock.fastForward(16_000);
    await expect.poll(() => snapshot?.id).toBeTruthy();
    await expectOneTimedAttempt(page, snapshot!);
    expect(postedRecipes).toEqual([gsRecipe, gsRecipe]);
  } finally {
    await stalledRoute?.abort().catch(() => {});
  }
});

test("the official GS PDF recovers from an incomplete response in the original popup", async ({ page }) => {
  const postedRecipes: unknown[] = [];
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.route(snapshotUrl, async route => {
    postedRecipes.push(route.request().postDataJSON());
    if (postedRecipes.length === 1) {
      await route.fulfill({ status: 201, contentType: "application/json", body: '{"questions":[' });
      return;
    }
    await fulfillSnapshot(route);
  });

  await selectTimedGs(page);
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Offline - PDF paper", exact: true }).tap();
  const print = await popup;
  await expect(print.getByRole("button", { name: "Print / Save as PDF", exact: true })).toBeEnabled();
  const questions = print.locator(".print-question");
  await expect(questions).toHaveCount(56);
  expect(await questions.evaluateAll(items => items.map(item => item.getAttribute("data-question-id")))).toEqual(gsIds);
  await expect(print.locator(".print-option-list [data-option-key]")).toHaveCount(224);
  expect(page.context().pages()).toEqual([page, print]);
  expect(postedRecipes).toEqual([gsRecipe, gsRecipe]);
});

test("the official GS launch displays a paper conflict without retrying", async ({ page }) => {
  const conflict = "The syllabus changed. Refresh the library before starting a new test.";
  const postedRecipes: unknown[] = [];
  await page.route(snapshotUrl, async route => {
    postedRecipes.push(route.request().postDataJSON());
    await route.fulfill({ status: 409, json: { error: conflict } });
  });

  const start = await selectTimedGs(page);
  await start.tap();
  await expect(page.getByRole("alert")).toHaveText(conflict);
  await expect(start).toBeEnabled();
  await expect(page).toHaveURL(paperUrl);
  expect(postedRecipes).toEqual([gsRecipe]);
});

test("the official GS launch lets the user retry after the connection stays unavailable", async ({ page }) => {
  const postedRecipes: unknown[] = [];
  let snapshot: PracticeSnapshot | undefined;
  await page.route(snapshotUrl, async route => {
    postedRecipes.push(route.request().postDataJSON());
    if (postedRecipes.length <= 2) {
      await route.abort("connectionreset");
      return;
    }
    snapshot = await fulfillSnapshot(route);
  });

  const start = await selectTimedGs(page);
  await start.tap();
  await expect(page.getByRole("alert")).toContainText(/try again/i);
  await expect(start).toBeEnabled();
  await expect(page).toHaveURL(paperUrl);
  expect(postedRecipes).toEqual([gsRecipe, gsRecipe]);

  await start.tap();
  await expect.poll(() => snapshot?.id).toBeTruthy();
  await expectOneTimedAttempt(page, snapshot!);
  expect(postedRecipes).toEqual([gsRecipe, gsRecipe, gsRecipe]);
});
