import { z } from "zod";

/** The tags a golden-set brief can carry. */
export const CaseTagSchema = z.enum(["short", "long", "ambiguous", "needs-sources"]);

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
