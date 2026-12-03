import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true });

test("phones can select either CSE paper without opening a picker", async ({ page }, testInfo) => {
  await page.goto("/prepare/CSE");

  const exams = page.getByRole("group", { name: "Preparation exam", exact: true });
  const papers = page.getByRole("group", { name: "Preparation paper", exact: true });
  const gs = papers.getByRole("button", { name: "GS Paper I", exact: true });
  const csat = papers.getByRole("button", { name: "GS Paper II / CSAT", exact: true });
  await expect(exams.getByRole("button")).toHaveCount(3);
  await expect(exams.getByRole("button", { name: "UPSC CSE", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(gs).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Change preparation selection", exact: true })).toBeHidden();

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const control of [...await exams.getByRole("button").all(), ...await papers.getByRole("button").all()]) {
      const bounds = await control.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.width).toBeGreaterThanOrEqual(44);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.screenshot({ path: testInfo.outputPath("mobile-cse-preparation.png") });

  await csat.tap();
  await expect(csat).toHaveAttribute("aria-pressed", "true");
  await expect(gs).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Open CSAT", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goBack();
  await expect(gs).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /^Open (?:Indian and World )?Geography$/ })).toBeVisible();
});

test("switching exams shows their final papers and retains each exam's own cart", async ({ page }, testInfo) => {
  await page.goto("/prepare/CSE");
  const exams = page.getByRole("group", { name: "Preparation exam", exact: true });
  const papers = page.getByRole("group", { name: "Preparation paper", exact: true });
  const cse = exams.getByRole("button", { name: "UPSC CSE", exact: true });
  const cds = exams.getByRole("button", { name: "UPSC CDS", exact: true });
  const nda = exams.getByRole("button", { name: "UPSC NDA", exact: true });
  const selectedCount = page.locator(".scope-mobile-bar .explorer-test-toggle strong");

  await nda.tap();
  await expect(page).toHaveURL(/\/prepare\/NDA(?:[?#]|$)/);
  await expect(nda).toHaveAttribute("aria-pressed", "true");
  const science = papers.getByRole("button", { name: "GAT Science", exact: true });
  const mathematics = papers.getByRole("button", { name: "Maths", exact: true });
  await expect(papers.getByRole("button", { name: "GAT English", exact: true })).toBeVisible();
  await expect(papers.getByRole("button", { name: "GAT GS", exact: true })).toBeVisible();
  await mathematics.tap();
  await expect(mathematics).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Open Pair of Straight Lines", exact: true })).toBeVisible();
  await science.tap();
  await expect(science).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Open Physics", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const library = page.locator(".scope-library-browser");
  await library.getByRole("button", { name: "Select topics", exact: true }).tap();
  await library.getByRole("button", { name: "Add entire folder", exact: true }).tap();
  await library.getByRole("button", { name: "Done", exact: true }).tap();
  await expect(selectedCount).toHaveText(/^[1-9][\d,]* MCQs$/);
  const ndaCount = await selectedCount.innerText();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: testInfo.outputPath("mobile-nda-preparation.png") });
  await page.reload();
  await expect(science).toHaveAttribute("aria-pressed", "true");
  await expect(selectedCount).toHaveText(ndaCount);

  await cds.tap();
  await expect(page).toHaveURL(/\/prepare\/CDS(?:[?#]|$)/);
  await expect(cds).toHaveAttribute("aria-pressed", "true");
  await expect(papers.getByRole("button", { name: "General Knowledge", exact: true })).toBeVisible();
  await expect(papers.getByRole("button", { name: "English", exact: true })).toBeVisible();
  await papers.getByRole("button", { name: "Elementary Mathematics", exact: true }).tap();
  await expect(papers.getByRole("button", { name: "Elementary Mathematics", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(selectedCount).toHaveText("0 MCQs");
  await cse.tap();
  await expect(page).toHaveURL(/\/prepare\/CSE(?:[?#]|$)/);
  await expect(selectedCount).toHaveText("0 MCQs");
  await nda.tap();
  await expect(page).toHaveURL(/\/prepare\/NDA(?:[?#]|$)/);
  await expect(science).toHaveAttribute("aria-pressed", "true");
  await expect(selectedCount).toHaveText(ndaCount);
});
