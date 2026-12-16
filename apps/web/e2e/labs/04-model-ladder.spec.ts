import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// Assessment 04.10: Lab 04 works from the reference runs alone, with no model and no download.
test("lab 04: reference runs fill the board, a run joins it, and its export imports elsewhere", async ({
  page,
  browser,
  baseURL,
}) => {
  const weights: string[] = [];
  page.on("request", (request) => {
    if (/huggingface\.co\/.*\/onnx\//.test(request.url())) weights.push(request.url());
  });

  await page.goto("/labs/04-model-ladder?engine=scripted");
  const rows = page.getByTestId("board-row");
  await expect(rows).not.toHaveCount(0, { timeout: 20_000 });
  const references = await rows.count();
  await expect(page.locator('[data-testid=board-row][data-source="local"]')).toHaveCount(0);
  await expect(page.getByTestId("chart-dot")).toHaveCount(references);
  await expect(page.getByTestId("unrecorded")).toHaveCount(3);
  await expect(page.getByTestId("reference-problem")).toHaveCount(0);

  await page.getByTestId("board-price").selectOption({ index: 1 });
  await expect(page.getByTestId("sort-cost")).toContainText("as of");
  await expect(page.locator("[data-col=cost]").first()).toHaveText(/^\$\d/);

  // The scripted engine alternates a wrong shape and a valid plan: every case is flaky.
  await page.locator("[data-testid=matrix-queue][data-strategy=v2]").first().click();
  await page.getByTestId("queue-start").click();
  const mine = page.locator('[data-testid=board-row][data-source="local"]');
  await expect(mine).toHaveCount(1, { timeout: 30_000 });
  await expect(mine.locator("[data-col=flaky]")).toHaveText("5");
  await expect(page.getByTestId("chart-dot")).toHaveCount(references + 1);
  await expect(page.getByTestId("queue-stop")).toHaveCount(0);

  await page.getByTestId("export-machine").fill("Smoke test machine");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-runs").click(),
  ]);
  const exported = await readFile(await download.path());

  // Somebody else's browser.
  const theirs = await browser.newContext({ baseURL });
  const other = await theirs.newPage();
  await other.goto("/labs/04-model-ladder?engine=scripted");
  await expect(other.getByTestId("board-row")).toHaveCount(references, { timeout: 20_000 });
  await other
    .getByTestId("import-runs")
    .setInputFiles({ name: "runs.json", mimeType: "application/json", buffer: exported });
  await expect(other.getByTestId("share-status")).toHaveText("Imported 1 new runs.");
  await expect(other.getByTestId("board-row")).toHaveCount(references + 1);
  await theirs.close();

  await page.getByTestId("course-mode").click();
  await expect(page.getByTestId("course-badge").first()).toHaveText("M04");
  expect(weights).toEqual([]);
});
