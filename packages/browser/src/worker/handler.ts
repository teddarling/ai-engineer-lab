import type { z } from "zod";
import { WorkerRequestSchema, type ErrorEvent, type WorkerEvent } from "./protocol.ts";

/** Side effects the handler needs, passed in so tests can replace them. */
export interface HandlerDeps {
  /** Keeps the worker busy for `ms` milliseconds. */
  readonly block: (ms: number) => void;
}

/** The request id from a message we couldn't parse, if it has one. */
const requestIdOf = (raw: unknown): string | null =>
  typeof raw === "object" && raw !== null && "requestId" in raw && typeof raw.requestId === "string"
    ? raw.requestId
    : null;

const invalidRequest = (raw: unknown, error: z.ZodError): ErrorEvent => ({
  type: "error",
  requestId: requestIdOf(raw),
  error: {
    code: "invalid_request",
    message: "The worker received a message it doesn't understand.",
    issues: error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "symbol" ? String(p) : p)),
      message: issue.message,
    })),
  },
});

/**
 * Handles one message that arrived in the worker and returns the events to send back.
 * A bad message is expected (it's an untyped boundary), so it becomes an error
 * event: a value, not an exception. The worker keeps running.
 */
export const handleMessage = (raw: unknown, deps: HandlerDeps): readonly WorkerEvent[] => {
  const parsed = WorkerRequestSchema.safeParse(raw);
  if (!parsed.success) return [invalidRequest(raw, parsed.error)];

  const request = parsed.data;
  switch (request.type) {
    case "ping":
      return [{ type: "pong", requestId: request.requestId }];
    case "block":
      deps.block(request.ms);
      return [{ type: "done", requestId: request.requestId }];
    case "echo":
      return [{ type: "echo", requestId: request.requestId, text: request.text }];
  }
};
