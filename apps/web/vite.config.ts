import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { type Connect, defineConfig, type Plugin } from "vite";
import { ortAssets } from "./ort-assets.ts";

/**
 * Cross-origin isolation. Multi-threaded WASM needs SharedArrayBuffer, and the
 * browser only allows it on pages served with these two headers.
 */
const ISOLATION_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
} as const;

/**
 * Sets the isolation headers on every response, in dev and in preview.
 * Vite's own `server.headers` isn't enough: React Router serves HTML pages from
 * its own middleware, which skips it.
 */
const setHeaders: Connect.NextHandleFunction = (_req, res, next) => {
  for (const [key, value] of Object.entries(ISOLATION_HEADERS)) res.setHeader(key, value);
  next();
};

/** A Vite plugin that adds the isolation headers to the dev and preview servers. */
const crossOriginIsolation = (): Plugin => ({
  name: "cross-origin-isolation",
  configureServer: (server) => void server.middlewares.use(setHeaders),
  configurePreviewServer: (server) => void server.middlewares.use(setHeaders),
});

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [crossOriginIsolation(), ortAssets(), tailwindcss(), reactRouter()],
  // Scan the app at startup so Vite finds every dependency before the first page load.
  // Without it, the first load after a restart can fail while Vite re-bundles dependencies.
  // The workers are listed too: otherwise Vite finds Transformers.js only when a model
  // first loads, and reloads the page in the middle of it.
  server: { warmup: { clientFiles: ["./app/**/*.tsx", "./app/workers/*.ts"] } },
  // Workers are ES modules, so they can import packages like the main thread does.
  worker: { format: "es" },
});
