import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 412, height: 847 },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: "block",
});

test("a search question shows its source and syllabus without interrupting the mobile attempt", async ({ page }) => {
  await page.goto("/?q=No-Confidence+Motion+in+India", { waitUntil: "domcontentloaded" });
  const card = page.locator(".pyq-search-card").filter({ hasText: "CSE 2014 · GS-I · Q63" });
  await expect(card).toHaveCount(1);
  await expect(card.getByText("Open question and source", { exact: true })).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Original source for CSE 2014 · GS-I · Q63" }))
    .toHaveAttribute("href", "/pyqs/CSE/2014/cse-2014-gs-i-63");

  const syllabus = card.getByRole("link", { name: /Open Sessions and procedures in the CSE syllabus/i });
  await expect(syllabus).toContainText("Sessions and procedures");
  await expect(syllabus).toHaveAttribute("href", /\/prepare\/CSE\?scope=[^&]+&view=cse-gs$/);
  expect(await syllabus.innerText()).not.toMatch(/[›→]\s*[›→]/);

  const statement = card.locator(".paper-statement").first();
  await expect(statement).toHaveCSS("display", "grid");
  await expect(statement.locator("b")).toHaveText("1.");
  const options = card.getByRole("radiogroup");
  const wrong = options.getByRole("radio", { name: /^A:/ });
  const accepted = options.getByRole("radio", { name: /^C:/ });
  expect((await wrong.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expect(card.getByText(/Correct answer/)).toHaveCount(0);
  await wrong.tap();
  await expect(card.getByRole("status")).toContainText("Incorrect");
  await expect(card.getByRole("status").getByText("Correct answer C", { exact: true })).toBeVisible();
  await expect(wrong).toHaveAttribute("aria-checked", "true");
  await expect(accepted).toHaveClass(/is-correct/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the search syllabus link shows both ancestors and the destination for a deeper topic", async ({ page }) => {
  await page.goto("/?q=Hypobromous+acid", { waitUntil: "domcontentloaded" });
  const card = page.locator(".pyq-search-card").filter({ hasText: "NDA 2021 · I · Q56" });
  const syllabus = card.getByRole("link", { name: /Open .* in the NDA syllabus/ });
  await expect(syllabus).toContainText("Chemistry");
  await expect(syllabus).toContainText(/Acids[, ]+bases and salts/i);
  await expect(syllabus).toHaveAttribute("href", /\/prepare\/NDA\?scope=[^&]+&view=nda-science$/);
  expect(await syllabus.innerText()).not.toMatch(/[›→]\s*[›→]/);
});
