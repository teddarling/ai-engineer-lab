import {
  ChatMessageSchema,
  GenerateRequestSchema,
  GenerateResultSchema,
} from "@workbench/core/engine";
import { DeviceSchema, DtypeSchema } from "@workbench/core/models";
import { SpanSchema } from "@workbench/tracing";
import { z } from "zod";

/**
 * Every message between the main thread and the inference worker.
 *
 * `postMessage` is an untyped boundary, just like an HTTP API, so both directions
 * are Zod schemas and both ends validate what they receive. Each message has a
 * `type` (so the union can tell them apart) and a `requestId` (so a reply can be
 * matched to its request). Module 00 has two requests; Module 01 adds `load` and
 * `generate`, whose payloads reuse the request and result schemas in core.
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

/** Which weights to run, and where. The worker keeps one loaded model per runtime key. */
export const RuntimeKeySchema = z.object({
  modelId: z.string().min(1),
  device: DeviceSchema,
  dtype: DtypeSchema,
});
export interface RuntimeKey extends z.infer<typeof RuntimeKeySchema> {}

export const LoadRequestSchema = RuntimeKeySchema.extend({
  type: z.literal("load"),
  requestId: RequestIdSchema,
  /** Download bytes from the registry, so progress has the right total from the start. */
  expectedBytes: z.int().positive().optional(),
});

/** One generation on a loaded model. The payload is core's GenerateRequest, unchanged. */
export const GenerateMessageSchema = RuntimeKeySchema.extend({
  type: z.literal("generate"),
  requestId: RequestIdSchema,
  request: GenerateRequestSchema,
  /** Send `token` events as text arrives (lesson 02-02). */
  stream: z.boolean().optional(),
});

/** Stops a running generation. The generation still replies, with finishReason "abort". */
export const AbortRequestSchema = z.object({
  type: z.literal("abort"),
  requestId: RequestIdSchema,
  targetId: RequestIdSchema,
});

/** Frees a loaded model's memory (GPU buffers included). */
export const DisposeRequestSchema = RuntimeKeySchema.extend({
  type: z.literal("dispose"),
  requestId: RequestIdSchema,
});

/**
 * Renders messages with a model's chat template and counts the tokens. It only needs
 * the tokenizer (a few MB), not the weights, so any model's template can be shown.
 */
export const RenderRequestSchema = z.object({
  type: z.literal("render"),
  requestId: RequestIdSchema,
  modelId: z.string().min(1),
  messages: z.array(ChatMessageSchema).min(1),
});

/** Which models the worker holds in memory right now (Module 04's leak check). */
export const LoadedModelsRequestSchema = z.object({
  type: z.literal("loaded-models"),
  requestId: RequestIdSchema,
});

/** Speech to text: 16 kHz mono samples in, a transcript out. Loads the model on first use. */
export const TranscribeRequestSchema = RuntimeKeySchema.extend({
  type: z.literal("transcribe"),
  requestId: RequestIdSchema,
  // A custom check, so the type is any Float32Array (z.instanceof narrows it to one buffer kind).
  audio: z.custom<Float32Array>(
    (value) => value instanceof Float32Array,
    "Expected a Float32Array",
  ),
  language: z.string().optional(),
});

export const WorkerRequestSchema = z.discriminatedUnion("type", [
  PingRequestSchema,
  BlockRequestSchema,
  LoadRequestSchema,
  GenerateMessageSchema,
  DisposeRequestSchema,
  RenderRequestSchema,
  AbortRequestSchema,
  TranscribeRequestSchema,
  LoadedModelsRequestSchema,
]);
export type WorkerRequest = z.infer<typeof WorkerRequestSchema>;
export type LoadRequest = z.infer<typeof LoadRequestSchema>;
export type GenerateMessage = z.infer<typeof GenerateMessageSchema>;
export type DisposeRequest = z.infer<typeof DisposeRequestSchema>;
export type RenderRequest = z.infer<typeof RenderRequestSchema>;
export type AbortRequest = z.infer<typeof AbortRequestSchema>;
export type TranscribeRequest = z.infer<typeof TranscribeRequestSchema>;
export type LoadedModelsRequest = z.infer<typeof LoadedModelsRequestSchema>;

// Worker → main thread

export const PongEventSchema = z.object({
  type: z.literal("pong"),
  requestId: RequestIdSchema,
});

export const DoneEventSchema = z.object({
  type: z.literal("done"),
  requestId: RequestIdSchema,
});

/** Download progress for a `load`, summed over every file the model needs. */
export const ProgressEventSchema = z.object({
  type: z.literal("progress"),
  requestId: RequestIdSchema,
  /** The file that just moved, for example `onnx/model_q4f16.onnx`. */
  file: z.string(),
  loaded: z.number().min(0),
  total: z.number().min(0),
});

export const LoadedEventSchema = z.object({
  type: z.literal("loaded"),
  requestId: RequestIdSchema,
  /** Download (or cache read) plus compile, in milliseconds. */
  loadMs: z.number().min(0),
});

/** The reply to `generate`: core's GenerateResult, with usage and timing. */
export const GeneratedEventSchema = z.object({
  type: z.literal("generated"),
  requestId: RequestIdSchema,
  result: GenerateResultSchema,
});

export const RenderedPromptSchema = z.object({
  /** The exact text the model reads, special tokens and role markers included. */
  text: z.string(),
  /** Every token in that text. */
  inputTokens: z.int().min(0),
  /** Tokens in the message contents alone: what the user and the app wrote. */
  contentTokens: z.int().min(0),
});
export interface RenderedPrompt extends z.infer<typeof RenderedPromptSchema> {}

export const RenderedEventSchema = z.object({
  type: z.literal("rendered"),
  requestId: RequestIdSchema,
  prompt: RenderedPromptSchema,
});

/** New text from a streaming generation: about 16 ms of tokens, decoded by the streamer. */
export const TokenEventSchema = z.object({
  type: z.literal("token"),
  requestId: RequestIdSchema,
  text: z.string(),
});

/** The reply to `transcribe`. */
export const TranscribedEventSchema = z.object({
  type: z.literal("transcribed"),
  requestId: RequestIdSchema,
  text: z.string(),
  transcribeMs: z.number().min(0),
  /** Time spent loading the model first, or 0 when it was already loaded. */
  loadMs: z.number().min(0),
});

/** The reply to `loaded-models`: every model × device × dtype the worker keeps loaded. */
export const LoadedModelsEventSchema = z.object({
  type: z.literal("loaded-models"),
  requestId: RequestIdSchema,
  models: z.array(RuntimeKeySchema),
});

/** A span the worker finished, under the parent span id it was given. */
export const SpanEventSchema = z.object({
  type: z.literal("span"),
  requestId: RequestIdSchema,
  span: SpanSchema,
});

export const ErrorCodeSchema = z.enum([
  "invalid_request",
  "unsupported",
  "load_failed",
  "download_failed",
  "not_loaded",
  "generate_failed",
]);

export const ErrorEventSchema = z.object({
  type: z.literal("error"),
  /** null when the bad message didn't even carry a request id. */
  requestId: RequestIdSchema.nullable(),
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    /** Where validation failed, for example `["type"]`. Empty for other errors. */
    issues: z.array(
      z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }),
    ),
  }),
});

export const WorkerEventSchema = z.discriminatedUnion("type", [
  PongEventSchema,
  DoneEventSchema,
  ProgressEventSchema,
  LoadedEventSchema,
  GeneratedEventSchema,
  RenderedEventSchema,
  TokenEventSchema,
  TranscribedEventSchema,
  LoadedModelsEventSchema,
  SpanEventSchema,
  ErrorEventSchema,
]);
export type WorkerEvent = z.infer<typeof WorkerEventSchema>;
export type ErrorEvent = z.infer<typeof ErrorEventSchema>;
export type ProgressEvent = z.infer<typeof ProgressEventSchema>;

/** Events that report on a request that's still running. Every other event is its reply. */
const INTERIM: ReadonlySet<WorkerEvent["type"]> = new Set(["progress", "span", "token"]);

/** True when this event is the reply that finishes its request. */
export const isReply = (event: WorkerEvent): boolean => !INTERIM.has(event.type);

/** Sends an event back to the main thread. */
export type Emit = (event: WorkerEvent) => void;

/** An expected failure inside the worker, as an error event. */
export const workerError = (
  requestId: string,
  code: z.infer<typeof ErrorCodeSchema>,
  message: string,
): ErrorEvent => ({ type: "error", requestId, error: { code, message, issues: [] } });
