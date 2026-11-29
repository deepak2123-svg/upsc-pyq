import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("shows subjects early and restores the tapped row after a folder visit", async ({ page }) => {
  await page.goto("/");
  const library = page.locator(".scope-library-browser");
  const geography = library.getByRole("button", { name: "Open Geography", exact: true });
  await expect(geography).toBeEnabled();
  expect((await library.locator(".scope-card").first().boundingBox())!.y).toBeLessThan(240);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  const history = library.getByRole("button", { name: "Open History", exact: true });
  await history.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 180));
  const previousPosition = await page.evaluate(() => window.scrollY);
  await history.tap();
  const folder = library.getByRole("heading", { name: "History", exact: true });
  await expect(folder).toBeFocused();
  expect((await folder.boundingBox())!.y).toBeGreaterThanOrEqual(55);
  await library.getByRole("button", { name: "Back to previous folder" }).tap();
  await expect(history).toBeFocused();
  expect(Math.abs(await page.evaluate(() => window.scrollY) - previousPosition)).toBeLessThan(2);
});

test("runs preparation, sources, cart and setup as separate dialogs with a persistent short-screen footer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/");
  const prep = page.getByRole("button", { name: "Change preparation selection" });
  await prep.tap();
  const chooser = page.getByRole("dialog", { name: "Choose preparation" });
  await chooser.getByRole("button", { name: "Close preparation" }).tap();
  await expect(chooser).toHaveCount(0);
  await expect(prep).toBeFocused();

  const sources = page.getByRole("button", { name: /^Sources ·/ });
  await sources.tap();
  const filter = page.getByRole("dialog", { name: "Question sources" });
  await filter.getByRole("button", { name: /^NDA,/ }).tap();
  await filter.getByRole("button", { name: "Close question sources" }).tap();
  await expect(sources).toBeFocused();
  await expect(sources).toContainText("3");

  await page.getByRole("button", { name: "Add to test: Geography", exact: true }).tap();
  await page.locator(".explorer-test-toggle").tap();
  const cart = page.getByRole("dialog", { name: "Your test" });
  await expect(cart.getByText("1 added part")).toBeVisible();
  await cart.getByRole("button", { name: /^Finalise test/ }).tap();
  await expect(cart).toHaveCount(0);
  const setup = page.getByRole("dialog", { name: "Finalise test" });
  await expect(setup.getByText("MCQs available", { exact: true })).toBeVisible();
  await setup.getByRole("button", { name: "Offline - PDF paper" }).tap();
  await setup.getByLabel("Time printed on paper").selectOption("custom");
  const create = setup.getByRole("button", { name: /^Create PDF/ });
  await expect(create).toBeDisabled();
  const bounds = (await create.boundingBox())!;
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(600);
  await setup.getByRole("button", { name: "Close test setup" }).tap();
  await expect(cart).toBeVisible();
});
