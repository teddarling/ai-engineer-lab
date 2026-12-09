import { chromium, expect, test } from "@playwright/test";

// Assessment 01.8 (@model). A smoke test, not a quality test: Qwen3-0.6B returns
// some text for "Say hello." on whatever device this machine has, and its trace has
// the token counts and speed.
test("@model Qwen3-0.6B says something", async () => {
  test.setTimeout(10 * 60_000);
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/setup");
  await page.getByTestId("generate").click();
  await expect(page.getByTestId("answer")).not.toBeEmpty({ timeout: 9 * 60_000 });
  await expect(page.getByTestId("usage")).toContainText(/\d+ in · \d+ out tokens/);

  await page.goto("/traces");
  await page.getByTestId("trace-row").first().getByRole("link", { name: "generate" }).click();
  await page.getByTestId("span-row").first().click();
  const attrs = page.getByTestId("span-attributes");
  for (const name of [
    "input_tokens",
    "output_tokens",
    "workbench.ttft_ms",
    "output_tokens_per_sec",
  ]) {
    await expect(attrs).toContainText(name);
  }
  await context.close();
});
