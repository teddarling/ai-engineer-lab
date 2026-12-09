import { defineConfig } from "vitest/config";

// One Vitest run for the whole repo. Tests run in Node, which also proves
// that `core` (and anything else tested here) doesn't need a browser.
export default defineConfig({
  test: {
    include: ["{apps,packages,scripts}/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/build/**"],
  },
});
