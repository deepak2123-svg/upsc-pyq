import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { Bookmark, LocalAttempt, PracticeQuestion } from "../../lib/practice-types";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });

const savedAt = "2026-11-28T10:00:00.000Z";
const question: PracticeQuestion = {
  id: "fixture-question", exam: "NDA", year: 2025, paper: "II", questionNumber: 13,
  subject: "Geography", topic: "Geomorphology", subtopic: "Landforms",
  promptLines: ["Which feature is formed by deposition?"], options: { A: "Dune", B: "Gorge" },
  sourceTextHash: "test-fixture",
};
const attempt: LocalAttempt = {
  id: "unfinished", status: "in_progress", currentIndex: 0, elapsedSeconds: 30,
  answers: { [question.id]: "A" }, feedback: {}, startedAt: savedAt, updatedAt: savedAt,
  snapshot: {
    id: "unfinished", contentVersion: "test-fixture", createdAt: savedAt, questions: [question],
    recipe: { version: 5, paperKeys: ["NDA:II:GAT:2025"], count: "all", order: "newest" },
  },
};
const completed: LocalAttempt = {
  ...attempt, id: "finished", status: "completed",
  snapshot: { ...attempt.snapshot, id: "finished", questions: [{ ...question, subject: "History" }] },
  feedback: { [question.id]: { correct: true, correctAnswer: "A", explanation: null } },
  completedAt: savedAt, updatedAt: "2026-11-28T11:00:00.000Z",
};
const bookmark: Bookmark = {
  questionId: question.id, exam: question.exam, year: question.year, paper: question.paper,
  questionNumber: question.questionNumber, subject: question.subject, topic: question.topic,
  prompt: "Which feature is formed by deposition?\n" + "Longword".repeat(34), savedAt,
};

async function seedStorage(page: Page, version = 2) {
  await page.route("**/__local-library-fixture", route => route.fulfill({
    contentType: "text/html", body: "<!doctype html><title>Local library fixture</title>",
  }));
  await page.goto("/__local-library-fixture");
  await page.evaluate(async ({ version, attempts, bookmarks }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("upscpuraan-pyq", version);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("attempts", { keyPath: "id" }).createIndex("by-updated", "updatedAt");
        request.result.createObjectStore("bookmarks", { keyPath: "questionId" }).createIndex("by-saved", "savedAt");
      };
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["attempts", "bookmarks"], "readwrite");
      const attemptStore = tx.objectStore("attempts");
      const bookmarkStore = tx.objectStore("bookmarks");
      attempts.forEach(item => attemptStore.put(item));
      bookmarks.forEach(item => bookmarkStore.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { version, attempts: [attempt, completed], bookmarks: [bookmark] });
}

test("attempts preserve progress, download history, and confirm removal and bulk clearing", async ({ page }, testInfo) => {
  await seedStorage(page);
  await page.goto("/attempts");
  const list = page.getByRole("list", { name: "Saved attempts" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByText("In progress", { exact: true })).toBeVisible();
  await expect(list.getByText("100% accuracy", { exact: true })).toBeVisible();
  await expect(list.getByRole("link", { name: "Resume" })).toHaveAttribute("href", "/practice/unfinished");
  await expect(list.getByRole("link", { name: "View results" })).toHaveAttribute("href", "/practice/finished/results");

  const exportButton = page.getByRole("button", { name: "Export history" });
  const clearButton = page.getByRole("region", { name: "Data on this device" }).getByRole("button", { name: "Clear local data" });
  const deleteButton = list.getByRole("button", { name: "Delete Geography attempt" });
  for (const control of [exportButton, clearButton, deleteButton, list.getByRole("link", { name: "Resume" })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect((await clearButton.boundingBox())!.y).toBeGreaterThan((await list.boundingBox())!.y);
  await page.screenshot({ path: testInfo.outputPath("attempts-phone.png"), fullPage: true });

  const downloading = page.waitForEvent("download");
  await exportButton.tap();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^upsc-pyq-practise-history-\d{4}-\d{2}-\d{2}\.json$/);
  const exported = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(exported).toMatchObject({ version: 2, attempts: [completed, attempt], bookmarks: [bookmark] });

  await deleteButton.tap();
  const deletion = page.getByRole("dialog", { name: "Delete this attempt?" });
  await expect(deletion.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(deletion).toHaveCount(0);
  await expect(deleteButton).toBeFocused();
  await deleteButton.tap();
  await deletion.getByRole("button", { name: "Delete attempt" }).tap();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Attempts" })).toBeFocused();
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(1);

  await clearButton.tap();
  const clearing = page.getByRole("dialog", { name: "Clear local practice data?" });
  await expect(clearing).toContainText("all attempts and bookmarks");
  await expect(clearing.getByRole("button", { name: "Cancel" })).toBeFocused();
  await clearing.getByRole("button", { name: "Clear local data" }).tap();
  await expect(page.getByRole("heading", { name: "No attempts yet" })).toBeVisible();
  await page.goto("/bookmarks");
  await expect(page.getByRole("heading", { name: "No bookmarks yet" })).toBeVisible();
});

test("bookmarks wrap long prompts on narrow phones and persist confirmed removal", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedStorage(page);
  await page.goto("/bookmarks");
  const list = page.getByRole("list", { name: "Saved bookmarks" });
  await expect(list).toContainText("Which feature is formed by deposition?");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const remove = list.getByRole("button", { name: /Remove bookmark for NDA 2025/ });
  const bounds = (await remove.boundingBox())!;
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: testInfo.outputPath("bookmarks-phone.png"), fullPage: true });
  await remove.tap();
  const dialog = page.getByRole("dialog", { name: "Remove this bookmark?" });
  await dialog.getByRole("button", { name: "Cancel" }).tap();
  await expect(remove).toBeFocused();
  await remove.tap();
  await dialog.getByRole("button", { name: "Remove bookmark", exact: true }).tap();
  await expect(page.getByRole("link", { name: /Browse PYQs/ })).toHaveAttribute("href", "/library");
  await page.reload();
  await expect(page.getByRole("heading", { name: "No bookmarks yet" })).toBeVisible();
});

test("inaccessible practice storage presents an error and reload on both pages", async ({ page }) => {
  await seedStorage(page, 3);
  for (const route of ["attempts", "bookmarks"]) {
    await page.goto(`/${route}`);
    await expect(page.getByRole("alert")).toContainText(`Could not load ${route} from this browser.`);
    await expect(page.getByRole("button", { name: "Reload page" })).toBeEnabled();
    await expect(page.getByRole("status")).toHaveCount(0);
  }
});
