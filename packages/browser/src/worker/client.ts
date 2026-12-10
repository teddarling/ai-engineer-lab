import type { AbortSignalLike } from "@workbench/core/engine";
import type { AppError, Result } from "@workbench/core/result";
import { pendingReducer, type PendingState } from "./pending.ts";
import {
  isReply,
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
  /**
   * Sends a request and resolves with its reply event, or an error. Interim events
   * (progress, tokens, spans) for the request go to `onInterim`. Aborting `signal`
   * asks the worker to stop it; the request still resolves with its reply.
   */
  readonly request: (
    body: RequestBody,
    onInterim?: (event: WorkerEvent) => void,
    signal?: AbortSignalLike,
  ) => Promise<Result<WorkerEvent>>;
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

  const subscribe = (listener: (event: WorkerEvent) => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };

  worker.addEventListener("message", (message) => {
    // Validate what comes back, too: the boundary is untyped in both directions.
    const parsed = WorkerEventSchema.safeParse(message.data);
    if (!parsed.success) {
      console.warn("Ignored an invalid message from the worker", parsed.error.issues);
      return;
    }
    const event = parsed.data;
    for (const listener of listeners) listener(event);

    // Progress events go to listeners only. The request resolves with its reply.
    if (!isReply(event)) return;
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
    request: (body, onInterim, signal) => {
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
      const stop = onInterim
        ? subscribe((event) => {
            if (event.requestId === requestId && !isReply(event)) onInterim(event);
          })
        : () => {};
      const sendAbort = () =>
        worker.postMessage({ type: "abort", requestId: crypto.randomUUID(), targetId: requestId });
      return new Promise((resolve) => {
        resolvers.set(requestId, (result) => {
          stop();
          signal?.removeEventListener("abort", sendAbort);
          resolve(result);
        });
        worker.postMessage(request.data);
        if (signal?.aborted) sendAbort();
        else signal?.addEventListener("abort", sendAbort, { once: true });
      });
    },
    onEvent: subscribe,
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
