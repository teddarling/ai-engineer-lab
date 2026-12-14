import { z } from "zod";

export const FixtureOutputSchema = z.object({
  caseId: z.string().min(1),
  /** The model's raw text, exactly as decoded (special tokens skipped). */
  text: z.string(),
  outputTokens: z.int().nonnegative(),
});
/** One recorded model output. */
export interface FixtureOutput extends z.infer<typeof FixtureOutputSchema> {}

export const FixtureFileSchema = z.object({
  /** "qwen3-0.6b · json-v1" */
  name: z.string().min(1),
  model: z.string().min(1),
  dtype: z.string().min(1),
  device: z.string().min(1),
  promptVersion: z.string().min(1),
  /** Settings that change the output: thinking, temperature, token budget. */
  settings: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  datasetId: z.string().min(1),
  recordedAt: z.string().min(1),
  machine: z.string().min(1),
  outputs: z.array(FixtureOutputSchema).min(1),
});
/**
 * Real model outputs saved from traces, in data/fixtures/. Tests replay them, so they
 * check code against real model mistakes, not made-up ones.
 */
export interface FixtureFile extends z.infer<typeof FixtureFileSchema> {}
