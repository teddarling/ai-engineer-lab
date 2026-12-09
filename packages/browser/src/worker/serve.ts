import { handleMessage } from "./handler.ts";

/** The parts of a worker's global scope that `serve` uses. */
export interface WorkerScope {
  readonly addEventListener: (type: "message", listener: (event: MessageEvent) => void) => void;
  readonly postMessage: (message: unknown) => void;
}

/** Busy-waits. Blocking is the point: it's how the lab shows what a long model call does. */
const busyWait = (ms: number): void => {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Spin.
  }
};

/** Runs inside the worker: passes every message to the handler and posts its events back. */
export const serve = (scope: WorkerScope = globalThis as unknown as WorkerScope): void => {
  scope.addEventListener("message", (event) => {
    for (const out of handleMessage(event.data, { block: busyWait })) scope.postMessage(out);
  });
};
