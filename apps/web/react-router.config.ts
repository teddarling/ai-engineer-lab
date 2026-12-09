import type { Config } from "@react-router/dev/config";

export default {
  // No server: the model, the database, and the user's data all live in the browser.
  ssr: false,
  // Render the home page to HTML at build time. Other routes load in the browser.
  prerender: ["/"],
} satisfies Config;
