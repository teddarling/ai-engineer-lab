import { z } from "zod";

/** The tags a golden-set brief can carry. */
export const CaseTagSchema = z.enum([
  "short",
  "long",
  "ambiguous",
  "needs-sources",
  // M04: the five cases to run while experimenting, one or more of each kind.
  "smoke",
]);

export const BriefInputSchema = z.object({
  brief: z.string().min(1),
});

export const EvalCaseSchema = z.object({
  id: z.string().min(1),
  input: BriefInputSchema,
  tags: z.array(CaseTagSchema).default([]),
  /** What a good draft looks like, for the reviewer. */
  notes: z.string().optional(),
});
/** One input in a dataset: the same brief, every run. */
export interface EvalCase extends z.infer<typeof EvalCaseSchema> {}

export const DatasetFileSchema = z.object({
  name: z.string().min(1),
  /** Bump it whenever a case changes: runs on different versions aren't comparable. */
  version: z.int().positive(),
  cases: z.array(EvalCaseSchema).min(1),
});
/** A dataset as stored in data/*.json. */
export interface DatasetFile extends z.infer<typeof DatasetFileSchema> {}

export const VerdictSchema = z.enum(["pass", "fail"]);
export type Verdict = z.infer<typeof VerdictSchema>;

export const ReviewSchema = z.object({
  traceId: z.string().min(1),
  datasetId: z.string().min(1),
  caseId: z.string().min(1),
  verdict: VerdictSchema,
  /** One line on why. Required for a fail: a fail with no note tells you nothing to fix. */
  note: z.string(),
  /** Failure types, named from the notes ("no hook", "too long"). */
  labels: z.array(z.string().min(1)).default([]),
});
/** A person's verdict on one draft. */
export interface Review extends z.infer<typeof ReviewSchema> {}

/** What one case cost: tokens and speed, from its trace. Recorded next to scores, never scored. */
export const EvalMetricsSchema = z.object({
  inputTokens: z.int().nonnegative(),
  outputTokens: z.int().nonnegative(),
  reasoningTokens: z.int().nonnegative(),
  durationMs: z.number().nonnegative(),
  outputTokensPerSec: z.number().nonnegative(),
  /** To the first attempt's first token (M04). Runs from before it don't have it. */
  ttftMs: z.number().nonnegative().optional(),
});
/** Tokens and speed for one case of a run. */
export interface EvalMetrics extends z.infer<typeof EvalMetricsSchema> {}

/** "failed": the engine broke (device lost, out of memory). That isn't a wrong answer. */
export const EvalRunStatusSchema = z.enum(["running", "done", "cancelled", "failed"]);
export type EvalRunStatus = z.infer<typeof EvalRunStatusSchema>;

/** Where a run's model came from when it loaded. */
export const LoadFromSchema = z.enum(["download", "cache", "memory"]);
export type LoadFrom = z.infer<typeof LoadFromSchema>;

export const EvalRunSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  datasetId: z.string().min(1),
  model: z.string().min(1),
  device: z.string().min(1),
  dtype: z.string().min(1),
  /** What this run changed: the strategy, the prompt, a setting. */
  variant: z.string().min(1),
  status: EvalRunStatusSchema,
  startedAt: z.date(),
  endedAt: z.date().nullable(),
  /** Times each case ran (M04). */
  repeats: z.int().positive(),
  tier: z.string().nullable(),
  /** "local", or "reference" for runs imported from the author's machines. */
  source: z.enum(["local", "reference"]),
  machine: z.string().nullable(),
  datasetHash: z.string().nullable(),
  loadMs: z.number().nullable(),
  loadFrom: LoadFromSchema.nullable(),
});
/** One run of an eval: dataset × task × model × variant. */
export interface EvalRun extends z.infer<typeof EvalRunSchema> {}

export const EvalResultSchema = z.object({
  runId: z.string().min(1),
  caseId: z.string().min(1),
  scorer: z.string().min(1),
  /** Which repeat of the case, from 0. */
  repeat: z.int().nonnegative(),
  score: z.number().min(0).max(1),
  note: z.string(),
  traceId: z.string().nullable(),
  metrics: EvalMetricsSchema,
});
/** One scorer's result on one case. */
export interface EvalResult extends z.infer<typeof EvalResultSchema> {}
