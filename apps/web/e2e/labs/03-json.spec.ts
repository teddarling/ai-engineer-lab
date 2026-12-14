import { expect, test } from "@playwright/test";

// Smoke test for Lab 03, with the scripted engine: no model download.
test("lab 03: a run fills the matrix, a row opens its failing cases, a pattern warns", async ({
  page,
}) => {
  await page.goto("/labs/03-json?engine=scripted&cases=4");
  await expect(page.getByTestId("failure-gallery")).toBeVisible();
  await expect(page.getByTestId("failure-label")).not.toHaveCount(0);

  // Prompt v2 on the scripted engine: replies alternate wrong-shape and valid.
  await page.getByTestId("strategy").selectOption("v2");
  await page.getByTestId("run-v1").click();
  const row = page.getByTestId("parse-rate-row").first();
  await expect(row.getByTestId("parse-rate")).toHaveText(/^2\/4 parsed/, { timeout: 15_000 });
  await row.click();
  await expect(page.getByTestId("failing-case")).toHaveCount(2);
  await expect(page.getByTestId("failing-case").first()).toContainText("wrong_shape");

  // Constrained on the torture set: the scripted engine always obeys a constraint.
  await page.getByTestId("dataset").selectOption("torture");
  await page.getByTestId("strategy").selectOption("constrained");
  await page.getByTestId("run-v1").click();
  await expect(page.getByTestId("parse-rate-row")).toHaveCount(2, { timeout: 15_000 });
  await expect(page.getByTestId("parse-rate-row").nth(1).getByTestId("parse-rate")).toHaveText(
    /^4\/4 parsed/,
  );

  await page.getByTestId("schema-variant").selectOption("pattern");
  await expect(page.getByTestId("constrain-warning")).toContainText("pattern");

  await page.getByTestId("course-mode").click();
  await expect(page.getByTestId("course-badge").first()).toHaveText("M03");
});

// Assessment 03.10 (no model): the eval run page loads, and says when a run doesn't exist.
test("/evals/:runId loads", async ({ page }) => {
  await page.goto("/evals/no-such-run");
  await expect(page.getByText("No eval run no-such-run.")).toBeVisible();
});
