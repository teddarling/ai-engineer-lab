import { expect, test } from "@playwright/test";

// Smoke test for Lab 02, with the scripted engine: no model download.
test("lab 02: both columns, Show template, and Run ×5", async ({ page }) => {
  await page.goto("/labs/02-prompts-streaming?engine=scripted");
  await expect(page.getByTestId("column-A")).toBeVisible();
  await expect(page.getByTestId("column-B")).toBeVisible();

  await page.getByTestId("show-template").click();
  await expect(page.getByTestId("template-A")).toContainText("<|im_start|>system");
  await expect(page.getByTestId("template-B")).toContainText("<|im_start|>user");

  await page.getByTestId("run-x5").click();
  await expect(page.getByTestId("run-A")).toHaveCount(5);
  await expect(page.getByTestId("run-B")).toHaveCount(5);
  await expect(page.getByTestId("total-B")).toContainText("5 runs", { timeout: 15_000 });
  await expect(page.getByTestId("run-B").last()).toContainText("Scripted draft 5");

  await page.getByTestId("course-mode").click();
  await expect(page.getByTestId("course-badge").first()).toHaveText("M02");
});
