import { defineConfig } from "@playwright/test";

// One smoke test per lab page. Runs against the dev server in installed Chrome,
// because the course is built for Chrome.
export default defineConfig({
  testDir: "apps/web/e2e",
  use: { baseURL: "http://localhost:5173", channel: "chrome" },
  webServer: {
    command: "pnpm --filter @workbench/web dev",
    url: "http://localhost:5173",
    reuseExistingServer: true,
  },
});
