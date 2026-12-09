import { expect, test } from "@playwright/test";
import { chromium } from "@playwright/test";

// Assessment 01.9 (@model: downloads Qwen3-0.6B the first time, about 0.6 GB).
// After the first download the app must work with no network. "No network" here means
// every request that isn't to the app itself fails. (context.setOffline would cut off
// localhost too, and the app is served from localhost.) The Chrome profile is kept in
// node_modules/.cache, so later runs read the model from its cache.
test("@model after the first load, the model loads again offline", async () => {
  test.setTimeout(10 * 60_000);
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const outside: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:5173")) outside.push(r.url());
  });

  const load = async () => {
    await page.goto("/setup");
    await page.getByTestId("download-model").selectOption("onnx-community/Qwen3-0.6B-ONNX");
    await page.getByTestId("download").click();
    await expect(page.getByTestId("download-result")).toContainText("Ready", {
      timeout: 9 * 60_000,
    });
  };

  await load(); // online: downloads, or reads the cache from an earlier run
  outside.length = 0;
  await context.route(/^(?!http:\/\/localhost:5173)/, (route) =>
    route.abort("internetdisconnected"),
  );
  await load(); // offline: everything comes from this app and the browser cache
  expect(outside.filter((url) => !url.startsWith("blob:") && !url.startsWith("data:"))).toEqual([]);
  await context.close();
});
