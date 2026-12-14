import { z } from "zod";
import { SpanContextSchema } from "@workbench/tracing";
import { DeviceSchema, DtypeSchema, ModelFamilySchema } from "../models/index.ts";

/**
 * Request and result shapes for every text model call. They're shared: the worker
 * protocol validates against them today, and a future HTTP API would validate
 * against the same schemas.
 */

export const ChatRoleSchema = z.enum(["system", "user", "assistant", "tool"]);
export type ChatRole = z.infer<typeof ChatRoleSchema>;

export const ChatMessageSchema = z.object({
  role: ChatRoleSchema,
  content: z.string(),
});
/** One message in a chat. */
export interface ChatMessage extends z.infer<typeof ChatMessageSchema> {}

export const SamplingParamsSchema = z.object({
  temperature: z.number().min(0).max(2).optional(),
  topP: z.number().gt(0).max(1).optional(),
  maxNewTokens: z.int().positive().optional(),
  /** Above 1 makes repeating a token less likely. Small models loop without it. */
  repetitionPenalty: z.number().min(1).max(2).optional(),
  /** Transformers.js 4.3 doesn't take a seed, so sampling isn't reproducible yet. Kept for engines that do. */
  seed: z.int().optional(),
});
/** How the model picks tokens. Leave a field out to use the model's default. */
export interface SamplingParams extends z.infer<typeof SamplingParamsSchema> {}

export const OutputConstraintSchema = z.discriminatedUnion("type", [
  /** Only output that matches this JSON Schema (sent as plain JSON, so it crosses postMessage). */
  z.object({ type: z.literal("json_schema"), schema: z.record(z.string(), z.unknown()) }),
  /** Any JSON object. */
  z.object({ type: z.literal("json_object") }),
  /** A whole-string regular expression, such as a duration "0:45". */
  z.object({ type: z.literal("regex"), regex: z.string().min(1) }),
]);
/** What the output must match, enforced while the model writes it (constrained decoding). */
export type OutputConstraint = z.infer<typeof OutputConstraintSchema>;

export const GenerateRequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1),
  sampling: SamplingParamsSchema.optional(),
  /** Let a thinking model (Qwen3) think before it answers. Off by default. */
  thinking: z.boolean().optional(),
  /** The span this call belongs under. Passed explicitly: async context doesn't cross postMessage. */
  traceContext: SpanContextSchema.optional(),
  /** Restrict what the model can write. Engines that can't enforce it should refuse. */
  constraint: OutputConstraintSchema.optional(),
});
/** Everything a text engine needs for one generation. Later modules add tools and constraints. */
export interface GenerateRequest extends z.infer<typeof GenerateRequestSchema> {}

export const UsageSchema = z.object({
  inputTokens: z.int().min(0),
  outputTokens: z.int().min(0),
  /** Only thinking models report this. */
  reasoningTokens: z.int().min(0).optional(),
  totalTokens: z.int().min(0),
});
/** Token counts for one call, counted with the model's own tokenizer. */
export interface Usage extends z.infer<typeof UsageSchema> {}

export const FinishReasonSchema = z.enum(["stop", "length", "abort", "error"]);
export type FinishReason = z.infer<typeof FinishReasonSchema>;

export const GenerateResultSchema = z.object({
  /** The answer only. Thinking is never part of it. */
  text: z.string(),
  /** What a thinking model wrote inside <think>…</think>, if anything. */
  reasoning: z.string().optional(),
  finishReason: FinishReasonSchema,
  usage: UsageSchema,
  /** Time to first token. */
  ttftMs: z.number().min(0),
  durationMs: z.number().min(0),
});
/** One finished generation. Every result carries token usage and timing, from day one. */
export interface GenerateResult extends z.infer<typeof GenerateResultSchema> {}

export const EngineInfoSchema = z.object({
  modelId: z.string(),
  family: ModelFamilySchema,
  device: DeviceSchema,
  dtype: DtypeSchema,
  contextLength: z.int().positive(),
});
/** Which model an engine runs, where, and how big its context window is. */
export interface EngineInfo extends z.infer<typeof EngineInfoSchema> {}

/** Download progress while a model loads, summed over its files. */
export interface LoadProgress {
  readonly file: string;
  readonly loaded: number;
  readonly total: number;
}
