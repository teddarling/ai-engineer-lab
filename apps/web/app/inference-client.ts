import { createWorkerClient, type WorkerClient } from "@workbench/browser/worker";

let client: WorkerClient | undefined;

/**
 * The tab's one inference worker, created the first time it's needed.
 *
 * It lives at module scope, outside React. React StrictMode runs effects twice in
 * development, which would start two workers (and, from Module 01, load a 1 GB model
 * twice). It's created lazily because this module is also imported at build time,
 * where `Worker` doesn't exist.
 */
export const getInferenceClient = (): WorkerClient => {
  // Vite needs this exact `new Worker(new URL(...), { type: "module" })` form to bundle the worker.
  client ??= createWorkerClient(
    new Worker(new URL("./workers/inference.worker.ts", import.meta.url), { type: "module" }),
  );
  return client;
};

// Hot reload replaces this module. Stop the old worker so they don't pile up.
import.meta.hot?.dispose(() => {
  client?.close();
  client = undefined;
});
