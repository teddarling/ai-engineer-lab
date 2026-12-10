import { z } from "zod";

/**
 * One unit of work. Spans nest through `parentId`; the spans that share a `traceId`
 * make up one trace. Attribute names follow the OpenTelemetry GenAI conventions where
 * one exists (`gen_ai.*`), and use `workbench.*` where none does.
 */

export const SpanKindSchema = z.enum([
  "llm",
  "tool",
  "retrieval",
  "embedding",
  "agent",
  "router",
  "speech",
  "eval",
  "app",
]);
export type SpanKind = z.infer<typeof SpanKindSchema>;

export const SpanStatusSchema = z.enum(["ok", "error"]);
export type SpanStatus = z.infer<typeof SpanStatusSchema>;

export const AttrValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type AttrValue = z.infer<typeof AttrValueSchema>;

export const SpanSchema = z.object({
  traceId: z.string().min(1),
  spanId: z.string().min(1),
  parentId: z.string().min(1).optional(),
  /** "generate", "load", "bench", "worker.generate", … */
  name: z.string().min(1),
  kind: SpanKindSchema,
  /** Epoch milliseconds, so spans from the worker and the page line up. */
  startMs: z.number(),
  endMs: z.number().optional(),
  status: SpanStatusSchema,
  attrs: z.record(z.string(), AttrValueSchema),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
  error: z.object({ message: z.string(), stack: z.string().optional() }).optional(),
});
/** One finished (or failed) piece of work, with its timing and attributes. */
export interface Span extends z.infer<typeof SpanSchema> {}

/** Where a new span hangs in a trace: the trace it belongs to and its parent span. */
export const SpanContextSchema = z.object({
  traceId: z.string().min(1),
  spanId: z.string().min(1),
});
export interface SpanContext extends z.infer<typeof SpanContextSchema> {}

/** The attribute names the course records on model calls. */
export const ATTR = {
  model: "gen_ai.request.model",
  inputTokens: "gen_ai.usage.input_tokens",
  outputTokens: "gen_ai.usage.output_tokens",
  reasoningTokens: "workbench.usage.reasoning_tokens",
  totalTokens: "workbench.usage.total_tokens",
  device: "workbench.device",
  dtype: "workbench.dtype",
  loadMs: "workbench.load_ms",
  ttftMs: "workbench.ttft_ms",
  outputTokensPerSec: "workbench.output_tokens_per_sec",
  prefillTokensPerSec: "workbench.prefill_tokens_per_sec",
  contextUsedPct: "workbench.context_used_pct",
  finishReason: "gen_ai.response.finish_reasons",
} as const;
