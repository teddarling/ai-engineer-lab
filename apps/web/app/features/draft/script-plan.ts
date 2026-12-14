import { z } from "zod";

export const BeatSchema = z.object({
  text: z.string().min(3),
  seconds: z.number().int().min(1).max(30),
});
/** One beat of the script: what's said, and for how long. */
export interface Beat extends z.infer<typeof BeatSchema> {}

export const ScriptPlanSchema = z.object({
  title: z.string().min(3).max(80),
  hook: z.string().min(5).max(200),
  beats: z.array(BeatSchema).min(2).max(8),
  cta: z.string().min(3).max(120),
});
/** What a draft must look like. Shared by prompts, validation, constrained decoding, and scorers. */
export interface ScriptPlan extends z.infer<typeof ScriptPlanSchema> {}
