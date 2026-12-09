import { z } from "zod";

/**
 * Every message between the main thread and the inference worker.
 *
 * `postMessage` is an untyped boundary, just like an HTTP API, so both directions
 * are Zod schemas and both ends validate what they receive. Each message has a
 * `type` (so the union can tell them apart) and a `requestId` (so a reply can be
 * matched to its request). Module 00 has two requests; Module 01 adds `load` and
 * `generate`, whose payloads reuse the request and result schemas in core/engine.
 */

const RequestIdSchema = z.string().min(1);

// Main thread → worker

export const PingRequestSchema = z.object({
  type: z.literal("ping"),
  requestId: RequestIdSchema,
});

export const BlockRequestSchema = z.object({
  type: z.literal("block"),
  requestId: RequestIdSchema,
  /** How long the worker should stay busy. Capped, because it's a demo. */
  ms: z.int().min(0).max(10_000),
});

// Stretch task: echo sends text to the worker and gets the same text back.
export const EchoRequestSchema = z.object({
  type: z.literal("echo"),
  requestId: RequestIdSchema,
  text: z.string().max(10_000),
});

export const WorkerRequestSchema = z.discriminatedUnion("type", [
  PingRequestSchema,
  BlockRequestSchema,
  EchoRequestSchema,
]);
export type WorkerRequest = z.infer<typeof WorkerRequestSchema>;

// Worker → main thread

export const PongEventSchema = z.object({
  type: z.literal("pong"),
  requestId: RequestIdSchema,
});

export const DoneEventSchema = z.object({
  type: z.literal("done"),
  requestId: RequestIdSchema,
});

export const ErrorEventSchema = z.object({
  type: z.literal("error"),
  /** null when the bad message didn't even carry a request id. */
  requestId: RequestIdSchema.nullable(),
  error: z.object({
    code: z.enum(["invalid_request"]),
    message: z.string(),
    /** Where validation failed, for example `["type"]`. */
    issues: z.array(
      z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }),
    ),
  }),
});

export const EchoEventSchema = z.object({
  type: z.literal("echo"),
  requestId: RequestIdSchema,
  text: z.string(),
});

export const WorkerEventSchema = z.discriminatedUnion("type", [
  PongEventSchema,
  EchoEventSchema,
  DoneEventSchema,
  ErrorEventSchema,
]);
export type WorkerEvent = z.infer<typeof WorkerEventSchema>;
export type ErrorEvent = z.infer<typeof ErrorEventSchema>;
