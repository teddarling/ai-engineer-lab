import { chromium, expect, test } from "@playwright/test";

// Assessments 02.8 and 02.9 (@model): /workbench streams a real draft (the first text
// shows before the last), and Stop keeps the partial draft.
test("@model the workbench streams a draft, and Stop works", async () => {
  test.setTimeout(10 * 60_000);
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/workbench");
  const text = page.getByTestId("draft-text");

  // Real streaming: there is text on screen while the draft is still being written.
  await page.getByTestId("draft").click();
  await expect(page.getByTestId("draft-status")).toHaveText("Writing…", { timeout: 9 * 60_000 });
  await expect(text).not.toBeEmpty();
  await expect(page.getByTestId("draft-stats")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("draft-status")).toHaveText("Done.");

  // Stop halfway: the status says so, and the partial text stays.
  await page.getByTestId("draft").click();
  await expect(page.getByTestId("draft-status")).toHaveText("Writing…", { timeout: 60_000 });
  await page.getByTestId("stop").click();
  await expect(page.getByTestId("draft-status")).toHaveText(/Stopped/);
  await expect(page.getByTestId("draft-stats")).toContainText("abort", { timeout: 30_000 });
  await expect(text).not.toBeEmpty();
  await context.close();
});
