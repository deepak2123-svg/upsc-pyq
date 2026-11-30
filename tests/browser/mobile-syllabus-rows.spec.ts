import { expect, test, type Locator } from "@playwright/test";

const phoneWidth = 320;
test.use({ viewport: { width: phoneWidth, height: 568 }, isMobile: true, hasTouch: true });

async function expectTouchTarget(control: Locator) {
  await expect(control).toBeEnabled();
  await control.scrollIntoViewIfNeeded();
  const bounds = (await control.boundingBox())!;
  expect(bounds.width).toBeGreaterThanOrEqual(44);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(phoneWidth);
}

test("phone syllabus separates browsing from selection across subjects", async ({ page }) => {
  await page.goto("/");
  const library = page.locator(".scope-library-browser");
  const heading = library.locator(".scope-cards-heading h3");
  const open = (label: string) => library.getByRole("button", { name: `Open ${label}`, exact: true });
  const topic = (label: string) => library.getByRole("checkbox", { name: label, exact: true });
  const back = library.getByRole("button", { name: "Back to previous folder", exact: true });
  const syllabus = library.getByRole("button", { name: "Browse syllabus", exact: true });
  const examCounts = library.getByRole("button", { name: "Exam counts", exact: true });
  const selectTopics = library.getByRole("button", { name: "Select topics", exact: true });
  const done = library.getByRole("button", { name: "Done", exact: true });
  const rowAdd = library.getByRole("button", { name: /^Add to test:/ });
  const cartCount = page.locator(".scope-mobile-bar .explorer-test-toggle strong");

  await expectTouchTarget(open("Geography"));
  await expect(syllabus).toBeVisible();
  await expect(rowAdd).toHaveCount(0);
  await open("Geography").tap();
  await expect(heading).toHaveText("Geography");
  await expect(page.getByText("Geography", { exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(library.getByRole("navigation", { name: "Folder path", exact: true })).toHaveCount(0);
  await expectTouchTarget(syllabus);
  await syllabus.tap();
  const syllabusDrawer = page.getByRole("dialog", { name: "Library", exact: true });
  await expect(syllabusDrawer.getByRole("navigation", { name: "Syllabus", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(syllabusDrawer).toBeHidden();
  await expect(syllabus).toBeFocused();
  await expect(cartCount).toHaveText("0 MCQs");
  await expectTouchTarget(open("Human & Economic Geography"));
  await expect(rowAdd).toHaveCount(0);

  const geographyCounts = library.locator(".scope-card")
    .filter({ has: page.getByRole("button", { name: "Open Human & Economic Geography", exact: true }) })
    .locator(".scope-card-source-counts");
  await expect(examCounts).toHaveAttribute("aria-pressed", "false");
  await expect(geographyCounts).toBeHidden();
  await examCounts.tap();
  await expect(examCounts).toHaveAttribute("aria-pressed", "true");
  await expect(geographyCounts).toBeVisible();
  await expect(geographyCounts).toContainText("NDA");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(phoneWidth);
  await examCounts.tap();
  await expect(geographyCounts).toBeHidden();

  await back.tap();
  await open("History").tap();
  await expect(heading).toHaveText("History");
  await expectTouchTarget(open("Art & Culture"));
  await open("Art & Culture").tap();
  await expect(heading).toHaveText("Art & Culture");
  await expect(cartCount).toHaveText("0 MCQs");
  await expect(rowAdd).toHaveCount(0);

  await selectTopics.tap();
  await expect(done).toBeVisible();
  await expect(open("Architecture")).toHaveCount(0);
  const architecture = topic("Architecture");
  await expectTouchTarget(architecture);
  await expect(architecture).not.toBeChecked();
  await architecture.tap();
  await expect(heading).toHaveText("Art & Culture");
  await expect(architecture).toBeChecked();
  await expect(cartCount).toHaveText(/^[1-9][\d,]* MCQs$/);
  await architecture.tap();
  await expect(architecture).not.toBeChecked();
  await expect(cartCount).toHaveText("0 MCQs");

  await done.tap();
  await expect(architecture).toHaveCount(0);
  await expect(open("Architecture")).toBeVisible();
  await open("Architecture").tap();
  await expect(heading).toHaveText("Architecture");
  await selectTopics.tap();
  await topic("Rock-cut architecture").tap();
  await expect(topic("Rock-cut architecture")).toBeChecked();
  await done.tap();
  await back.tap();
  await selectTopics.tap();
  await expect(architecture).toBeChecked({ indeterminate: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(phoneWidth);
});
