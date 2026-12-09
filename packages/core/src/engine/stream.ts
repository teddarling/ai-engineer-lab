import { z } from "zod";
import { GenerateResultSchema } from "./schemas.ts";

/**
 * What a streaming generation yields, and what the stream reducer reacts to.
 * A stream is `token` chunks (batched text, not single tokens), then one `done` (with
 * the full result and usage) or one `error`. The app adds `start` and `abort`.
 */
export const GenerateChunkSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("token"), text: z.string(), tokens: z.int().min(0).optional() }),
  z.object({ type: z.literal("done"), result: GenerateResultSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type GenerateChunk = z.infer<typeof GenerateChunkSchema>;

export const StreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("abort") }),
  ...GenerateChunkSchema.options,
]);
/** Everything that can happen to a draft while it streams. */
export type StreamEvent = z.infer<typeof StreamEventSchema>;
