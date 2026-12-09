import { expect, test } from "@playwright/test";

// Smoke test for Lab 01. No model download: it checks the instrument, not a model.
test("lab 01: the run matrix, disabled options, and reference overlay", async ({ page }) => {
  // Pretend the GPU has no shader-f16, so q4f16 must be disabled with a reason.
  await page.addInitScript(() => {
    const gpu = navigator.gpu;
    if (!gpu) return;
    const real = gpu.requestAdapter.bind(gpu);
    gpu.requestAdapter = async (options) => {
      const adapter = await real(options);
      if (!adapter) return adapter;
      const features = new Set([...adapter.features].filter((f) => f !== "shader-f16"));
      return new Proxy(adapter, {
        get: (target, key) => (key === "features" ? features : Reflect.get(target, key, target)),
      });
    };
  });
  await page.goto("/labs/01-first-model");

  await expect(page.getByTestId("matrix-model")).toBeVisible();
  await expect(page.getByTestId("lab-isolated")).toHaveText("yes");
  const q4f16 = page.getByTestId("matrix-dtype").getByTestId("option-q4f16");
  await expect(q4f16).toBeDisabled();
  await expect(q4f16).toContainText("needs shader-f16");
  await expect(page.getByTestId("matrix-size")).toContainText("Download:");

  await page.getByTestId("reference-toggle").click();
  await expect(page.getByTestId("reference-runs")).toContainText("Apple M4 Max");

  await page.getByTestId("course-mode").click();
  await expect(page.getByTestId("course-badge").first()).toHaveText("M01");
});
