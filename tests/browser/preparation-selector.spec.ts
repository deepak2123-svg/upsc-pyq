import { expect, test } from "@playwright/test";

test("NDA papers stay directly available across screen sizes and preserve the selected section", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/prepare/NDA");
  const preparation = page.getByRole("region", { name: "Preparation", exact: true });
  const exams = preparation.getByRole("group", { name: "Preparation exam", exact: true });
  const papers = preparation.getByRole("group", { name: "Preparation paper", exact: true });
  const science = papers.getByRole("button", { name: "GAT Science", exact: true });
  const maths = papers.getByRole("button", { name: "Maths", exact: true });
  const english = papers.getByRole("button", { name: "GAT English", exact: true });

  await expect(exams.getByRole("button", { name: "UPSC NDA", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(papers.getByRole("button")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Change preparation selection", exact: true })).toHaveCount(0);

  await science.click();
  await expect(science).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Open Physics", exact: true })).toBeVisible();
  await maths.click();
  await expect(maths).toHaveAttribute("aria-pressed", "true");
  await expect(science).toHaveAttribute("aria-pressed", "false");
  await english.click();
  await expect(english).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(english).toHaveAttribute("aria-pressed", "true");

  const viewports = [
    { width: 320, height: 740 },
    { width: 412, height: 847 },
    { width: 768, height: 420 },
    { width: 1024, height: 900 },
    { width: 1600, height: 900 },
  ];
  for (const viewport of viewports) {
    const { width } = viewport;
    await page.setViewportSize(viewport);
    const bounds = await preparation.getByRole("button").evaluateAll(buttons =>
      buttons.map(button => {
        const { x, y, right, bottom, width, height } = button.getBoundingClientRect();
        return { x, y, right, bottom, width, height };
      })
    );
    for (const [index, box] of bounds.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      for (const next of bounds.slice(index + 1)) {
        expect(box.x >= next.right || box.right <= next.x || box.y >= next.bottom || box.bottom <= next.y).toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 412 || width === 1600) {
      await page.locator(".library-control-bar").screenshot({ path: testInfo.outputPath(`library-preparation-${width}.png`) });
    }
  }
  expect(errors).toEqual([]);
});

test("keyboard paper changes leave the library’s source choices intact", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/prepare/CSE");
  const exams = page.getByRole("group", { name: "Preparation exam", exact: true });
  const papers = page.getByRole("group", { name: "Preparation paper", exact: true });
  const sources = page.getByRole("group", { name: "Included exam sources", exact: true });
  const readSourceFilters = () => sources.getByRole("button").evaluateAll(buttons =>
    buttons.map(button => button.getAttribute("aria-pressed"))
  );
  const csat = papers.getByRole("button", { name: "GS Paper II / CSAT", exact: true });
  await expect(csat).toBeEnabled();
  const initial = await readSourceFilters();
  expect(initial).toHaveLength(4);

  await csat.press("Enter");
  await expect(csat).toHaveAttribute("aria-pressed", "true");
  await expect(csat).toBeFocused();
  await expect(page.getByRole("button", { name: "Open CSAT", exact: true })).toBeVisible();
  expect(await readSourceFilters()).toEqual(initial);

  const cds = exams.getByRole("button", { name: "UPSC CDS", exact: true });
  await cds.press("Space");
  await expect(page).toHaveURL("/prepare/CDS");
  await expect(cds).toHaveAttribute("aria-pressed", "true");
  const maths = papers.getByRole("button", { name: "Elementary Mathematics", exact: true });
  await maths.press("Enter");
  await expect(maths).toHaveAttribute("aria-pressed", "true");
});

test("the Trends picker dismisses with Escape and outside clicks without changing selection", async ({ page }) => {
  await page.goto("/trends?exam=NDA");
  const summary = page.getByRole("button", { name: "Change preparation selection", exact: true });
  const options = page.locator(".preparation-selector-options");
  const nda = page.getByRole("button", { name: "UPSC NDA", exact: true });
  await expect(summary).toBeEnabled();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  const beforeUrl = page.url();
  const beforeSelection = await summary.textContent();

  await summary.press("Enter");
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await expect(nda).toBeFocused();
  await nda.press("Escape");
  await expect(options).toBeHidden();
  await expect(summary).toBeFocused();

  await summary.click();
  await expect(options).toBeVisible();
  await page.getByRole("searchbox", { name: "PYQ term", exact: true }).click();
  await expect(options).toBeHidden();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  expect(await summary.textContent()).toBe(beforeSelection);
  await expect(page).toHaveURL(beforeUrl);
});
