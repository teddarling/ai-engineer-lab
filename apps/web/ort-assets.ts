import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type { Plugin } from "vite";

/**
 * Serves ONNX Runtime's WASM files from the app at /ort/, in dev and in the build.
 *
 * Transformers.js loads them from a CDN by default, which breaks the offline rule.
 * The worker points ONNX Runtime at /ort/ instead (lesson 01-02). The files are big
 * (27 MB), so they're copied from node_modules rather than committed.
 */
export const ORT_FILES = [
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
] as const;

/** onnxruntime-web's dist folder: the exact version Transformers.js depends on. */
const ortDist = (): string => {
  const fromBrowser = createRequire(
    resolve(import.meta.dirname, "../../packages/browser/package.json"),
  );
  const transformers = fromBrowser.resolve("@huggingface/transformers");
  return dirname(createRequire(transformers).resolve("onnxruntime-web"));
};

const TYPES: Record<string, string> = { mjs: "text/javascript", wasm: "application/wasm" };

export const ortAssets = (): Plugin => {
  const dist = ortDist();
  return {
    name: "ort-assets",
    configureServer: (server) =>
      void server.middlewares.use((req, res, next) => {
        const name = req.url?.match(/^\/ort\/([\w.-]+)$/)?.[1];
        if (!name || !(ORT_FILES as readonly string[]).includes(name)) return next();
        res.setHeader(
          "Content-Type",
          TYPES[name.split(".").at(-1) ?? ""] ?? "application/octet-stream",
        );
        res.end(readFileSync(join(dist, name)));
      }),
    generateBundle(this) {
      // Only the browser build needs them, not the prerender build.
      if (this.environment.name !== "client") return;
      for (const name of ORT_FILES) {
        this.emitFile({
          type: "asset",
          fileName: `ort/${name}`,
          source: readFileSync(join(dist, name)),
        });
      }
    },
  };
};
