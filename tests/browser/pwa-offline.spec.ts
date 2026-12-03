import { expect, test } from "@playwright/test";

test("the app installs with one Home download and reopens visited pages offline", async ({ context, page }) => {
  const installRequests: string[] = [];
  context.on("request", request => {
    if (request.serviceWorker()) installRequests.push(new URL(request.url()).pathname);
  });

  await page.goto("/attempts", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  expect(installRequests.filter(path => path === "/")).toHaveLength(1);
  expect(installRequests).not.toContain("/app");

  // Load the app under the active worker so the current page assets are available offline.
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(url => url.pathname === "/");
  const home = page.getByRole("heading", { name: "CSE question library" });
  await expect(home).toBeVisible();
  await page.goto("/attempts", { waitUntil: "domcontentloaded" });
  const attempts = page.getByRole("heading", { name: "Attempts", exact: true });
  await expect(attempts).toBeVisible();
  await page.waitForFunction(async () => Boolean(await caches.match("/attempts")));

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(attempts).toBeVisible();
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(url => url.pathname === "/");
  await expect(home).toBeVisible();
});
