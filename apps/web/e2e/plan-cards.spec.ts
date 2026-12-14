import { chromium, expect, test } from "@playwright/test";

// Assessment 03.10 (@model): /workbench turns the brief into a typed plan shown as cards.
test("@model the workbench makes a script plan and shows it as cards", async () => {
  test.setTimeout(10 * 60_000);
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/workbench");
  await page.getByTestId("make-plan").click();
  await expect(page.getByTestId("plan")).toBeVisible({ timeout: 9 * 60_000 });
  await expect(page.getByTestId("plan-hook")).not.toBeEmpty();
  expect(await page.getByTestId("plan-beat").count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("plan-stats")).toContainText(/attempt.* · \d+ tokens/);
  await context.close();
});
