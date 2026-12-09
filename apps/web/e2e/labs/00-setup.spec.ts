import { expect, test } from "@playwright/test";

// Smoke test for Lab 00. Later modules must keep this passing.
test("lab 00: worker, database, and Course mode work", async ({ page }) => {
  await page.goto("/labs/00-setup");

  // The page is cross-origin isolated (COOP/COEP from the dev server).
  await expect(page.getByTestId("env-isolated")).toHaveText("yes");

  // A ping round-trips through the worker.
  await page.getByRole("button", { name: "Ping", exact: true }).click();
  await expect(page.getByTestId("ping-last")).toContainText("ms");

  // A bad message comes back as a typed error event.
  await page.getByRole("button", { name: "Send a bad message" }).click();
  await expect(page.getByTestId("bad-message-reply")).toContainText("invalid_request");

  // pgvector works in the tab: perpendicular vectors have cosine distance 1.
  await page.getByRole("button", { name: "Perpendicular" }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("sql-cell-distance")).toHaveText("1");

  // Course mode shows the M00 badge on every panel.
  await page.getByTestId("course-mode").click();
  await expect(page.getByTestId("course-badge").first()).toHaveText("M00");
  await expect(page.getByTestId("course-badge")).toHaveCount(5);
});
