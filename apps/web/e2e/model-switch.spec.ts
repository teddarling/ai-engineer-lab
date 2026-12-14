import { chromium, expect, test } from "@playwright/test";

// Assessment 04.9 (@model): switching models twice leaves exactly one model in the
// worker, and the model switched to generates.
test("@model switching twice leaves one live model, and it generates", async () => {
  test.setTimeout(15 * 60_000);
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/labs/04-model-ladder");
  for (const n of [1, 2]) {
    const before = (await page.getByTestId("switch-said").allInnerTexts())[0] ?? "";
    await page.getByTestId("switch-model").click();
    await expect(page.getByTestId("switch-said")).not.toHaveText(before, { timeout: 14 * 60_000 });
    await expect(page.getByTestId("loaded-count"), `after switch ${n}`).toHaveText(
      /^1 model loaded/,
    );
  }
  await expect(page.getByTestId("switch-said")).toContainText(":");
  await context.close();
});
