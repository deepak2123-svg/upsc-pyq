import { expect, test } from "@playwright/test";

test("the preparation picker stays anchored while choosing NDA papers and GAT sections", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/prepare/NDA");
  const summary = page.getByRole("button", { name: "Change preparation selection", exact: true });
  const options = page.locator(".preparation-selector-options");
  const sections = page.getByRole("group", { name: "GAT section", exact: true });
  const papers = page.getByRole("group", { name: "Paper", exact: true });

  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await summary.click();
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "UPSC NDA", exact: true })).toBeFocused();
  await sections.getByRole("button", { name: "Science", exact: true }).click();
  await expect(options).toBeHidden();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await expect(summary).toContainText("NDA");
  await expect(summary).toContainText("GAT");
  await expect(summary).toContainText("Science");
  await expect(summary).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("preparation-selector-collapsed.png"), fullPage: true });

  await summary.click();
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await papers.getByRole("button", { name: "Mathematics", exact: true }).click();
  await expect(options).toBeHidden();
  await expect(summary).toContainText("Mathematics");

  await summary.click();
  await papers.getByRole("button", { name: "GAT", exact: true }).click();
  await expect(sections).toBeVisible();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  const english = sections.getByRole("button", { name: "English", exact: true });
  await english.click();
  await expect(options).toBeHidden();
  await page.reload();
  await expect(summary).toContainText("English");
  await summary.click();
  await expect(english).toHaveAttribute("aria-pressed", "true");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(summary).toBeHidden();
  const mobilePapers = page.getByRole("group", { name: "Preparation paper", exact: true });
  await expect(mobilePapers.getByRole("button", { name: "GAT English", exact: true })).toHaveAttribute("aria-pressed", "true");
  await mobilePapers.getByRole("button", { name: "GAT Science", exact: true }).click();
  await expect(mobilePapers.getByRole("button", { name: "GAT Science", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("preparation-selector-mobile.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("the compact preparation popup dismisses without changing exam sources", async ({ page }) => {
  await page.goto("/prepare/NDA");
  const summary = page.getByRole("button", { name: "Change preparation selection", exact: true });
  await expect(summary).toBeEnabled();
  const options = page.locator(".preparation-selector-options");
  const exams = page.getByRole("group", { name: "Preparing for", exact: true });
  const sources = page.getByRole("group", { name: "Included exam sources", exact: true }).getByRole("button");
  const readSourceFilters = () => sources.evaluateAll(buttons => buttons.map(button => ({
    name: button.getAttribute("aria-label"),
    pressed: button.getAttribute("aria-pressed"),
  })));
  const sourceFilters = await readSourceFilters();
  expect(sourceFilters).toHaveLength(4);
  const beforeUrl = page.url();

  await summary.click();
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await expect(options).toBeVisible();
  const panel = (await options.boundingBox())!;
  expect(panel.width).toBeLessThanOrEqual(440);
  await expect(exams.getByRole("button")).toHaveText(["NDA", "CDS", "CSE"]);
  const widths = await Promise.all(["NDA", "CDS", "CSE"].map(async exam => {
    const button = exams.getByRole("button", { name: `UPSC ${exam}`, exact: true });
    return (await button.boundingBox())!.width;
  }));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);

  await page.getByRole("searchbox", { name: "PYQ term", exact: true }).click();
  await expect(options).toBeHidden();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(beforeUrl);
  expect(await readSourceFilters()).toEqual(sourceFilters);
});

test("the selector supports keyboard and reduced motion across CSE and CDS", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/prepare/CSE");
  const summary = page.getByRole("button", { name: "Change preparation selection", exact: true });
  const options = page.locator(".preparation-selector-options");
  await expect(summary).toBeVisible();
  await summary.click();
  await page.getByRole("button", { name: "GS Paper II / CSAT", exact: true }).click();
  await expect(summary).toContainText("GS Paper II / CSAT");
  await expect(options).toBeHidden();

  await summary.press("Enter");
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "UPSC CDS", exact: true }).click();
  await expect(page).toHaveURL("/prepare/CDS");
  await expect(summary).toBeVisible();
  await summary.click();
  await page.getByRole("button", { name: "Elementary Mathematics", exact: true }).click();
  await expect(summary).toContainText("Elementary Mathematics");

  await summary.click();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "UPSC CDS", exact: true }).press("Escape");
  await expect(options).toBeHidden();
  await expect(summary).toBeFocused();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await expect(summary).toContainText("CDS");
  await expect(summary).toContainText("Elementary Mathematics");
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
