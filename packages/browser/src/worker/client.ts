import type { AppError, Result } from "@workbench/core/result";
import { pendingReducer, type PendingState } from "./pending.ts";
import {
  WorkerEventSchema,
  WorkerRequestSchema,
  type WorkerEvent,
  type WorkerRequest,
} from "./protocol.ts";

/** The parts of a Worker the client uses. Tests pass a fake with the same shape. */
export interface WorkerLike {
  readonly postMessage: (message: unknown) => void;
  readonly addEventListener: (type: "message", listener: (event: MessageEvent) => void) => void;
  readonly terminate: () => void;
}

/** A request without its id: the client adds one. */
export type RequestBody = WorkerRequest extends infer R
  ? R extends WorkerRequest
    ? Omit<R, "requestId">
    : never
  : never;

/** A typed way to talk to the worker. */
export interface WorkerClient {
  /** Sends a request and resolves with its reply event, or an error. */
  readonly request: (body: RequestBody) => Promise<Result<WorkerEvent>>;
  /** Calls `listener` for every valid event from the worker. Returns an unsubscribe function. */
  readonly onEvent: (listener: (event: WorkerEvent) => void) => () => void;
  /** Posts anything, unvalidated. Only for the lab's bad-message demo. */
  readonly postRaw: (message: unknown) => void;
  /** Requests still waiting for a reply. */
  readonly pending: () => PendingState;
  readonly close: () => void;
}

const failure = (code: string, message: string): Result<never> => ({
  ok: false,
  error: { code, message },
});

/**
 * Wraps a Worker in a typed client. No class: the state (pending requests, their
 * resolvers, the listeners) lives in this closure.
 */
export const createWorkerClient = (worker: WorkerLike): WorkerClient => {
  let pending: PendingState = {};
  const resolvers = new Map<string, (result: Result<WorkerEvent>) => void>();
  const listeners = new Set<(event: WorkerEvent) => void>();

  worker.addEventListener("message", (message) => {
    // Validate what comes back, too: the boundary is untyped in both directions.
    const parsed = WorkerEventSchema.safeParse(message.data);
    if (!parsed.success) {
      console.warn("Ignored an invalid message from the worker", parsed.error.issues);
      return;
    }
    const event = parsed.data;
    for (const listener of listeners) listener(event);

    const id = event.requestId;
    const resolve = id === null ? undefined : resolvers.get(id);
    if (id === null || !resolve) return;
    resolvers.delete(id);
    pending = pendingReducer(pending, { type: "settled", requestId: id });
    resolve(
      event.type === "error"
        ? { ok: false, error: event.error satisfies AppError }
        : { ok: true, value: event },
    );
  });

  return {
    request: (body) => {
      const request = WorkerRequestSchema.safeParse({ ...body, requestId: crypto.randomUUID() });
      if (!request.success)
        return Promise.resolve(failure("invalid_request", request.error.message));
      const { requestId, type } = request.data;
      pending = pendingReducer(pending, {
        type: "sent",
        requestId,
        request: type,
        at: performance.now(),
      });
      return new Promise((resolve) => {
        resolvers.set(requestId, resolve);
        worker.postMessage(request.data);
      });
    },
    onEvent: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    postRaw: (message) => worker.postMessage(message),
    pending: () => pending,
    close: () => {
      worker.terminate();
      for (const resolve of resolvers.values())
        resolve(failure("closed", "The worker was closed."));
      resolvers.clear();
      pending = {};
    },
  };
};
