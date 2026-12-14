import { chromium, expect, test } from "@playwright/test";

// Assessment 03.9 (@model). Constrained decoding on Qwen3-0.6B: every one of the first
// five golden briefs comes back as a valid ScriptPlan, in one attempt each.
test("@model constrained Qwen3-0.6B returns 5 valid plans", async () => {
  test.setTimeout(10 * 60_000);
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/labs/03-json?cases=5");
  await page.getByTestId("model").selectOption("onnx-community/Qwen3-0.6B-ONNX");
  await page.getByTestId("strategy").selectOption("constrained");
  await page.getByTestId("run-v1").click();
  const row = page.getByTestId("parse-rate-row").filter({ hasText: "Constrained" });
  await expect(row.getByTestId("parse-rate")).toHaveText(/^5\/5 parsed/, { timeout: 9 * 60_000 });
  await expect(row).toContainText("1.0 attempts/case");
  await context.close();
});
