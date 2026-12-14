import {
  getEvalRun,
  insertEvalResults,
  insertEvalRun,
  listEvalResults,
  type WorkbenchDb,
} from "@workbench/db";
import { z } from "zod";
import { EvalMetricsSchema } from "./schemas.ts";

export const ReferenceResultSchema = z.object({
  caseId: z.string().min(1),
  scorer: z.string().min(1),
  repeat: z.int().nonnegative(),
  score: z.number().min(0).max(1),
  note: z.string(),
  metrics: EvalMetricsSchema,
});

export const ReferenceRunSchema = z.object({
  name: z.string().min(1),
  model: z.string().min(1),
  device: z.string().min(1),
  dtype: z.string().min(1),
  variant: z.string().min(1),
  repeats: z.int().positive(),
  results: z.array(ReferenceResultSchema).min(1),
});
/** One exported run: what ran, and every result. */
export interface ReferenceRun extends z.infer<typeof ReferenceRunSchema> {}

export const ReferenceFileSchema = z.object({
  /** "Apple M4 Max, 48 GB unified" */
  machine: z.string().min(1),
  tier: z.string().min(1),
  /** When and with which Chrome. */
  recorded: z.string().min(1),
  /** The dataset these runs used ("briefs-golden@1"), and a hash of its cases. */
  datasetId: z.string().min(1),
  datasetHash: z.string().regex(/^[0-9a-f]{8}$/),
  runs: z.array(ReferenceRunSchema),
});
/** data/reference-runs/*.json, and Lab 04's export: runs from another machine. */
export interface ReferenceFile extends z.infer<typeof ReferenceFileSchema> {}

/**
 * Loads another machine's runs as eval runs with source "reference", so they sit on the
 * leaderboard next to yours. Rejects a file from a different dataset version: comparing
 * those would be silently wrong. Importing the same file twice changes nothing.
 */
export const importReferenceRuns = async (
  db: WorkbenchDb,
  raw: unknown,
  expectedHash: string,
): Promise<{ ok: true; imported: number } | { ok: false; error: string }> => {
  const parsed = ReferenceFileSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, error: `Not a reference file: ${parsed.error.issues[0]?.message}` };
  const file = parsed.data;
  if (file.datasetHash !== expectedHash) {
    return {
      ok: false,
      error: `These runs used another dataset (${file.datasetHash}, yours is ${expectedHash}). Re-export them from the same golden set.`,
    };
  }
  const slug = file.machine
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  let imported = 0;
  for (const [i, run] of file.runs.entries()) {
    const id = `ref-${slug}-${i}-${run.model.split("/").at(-1)}-${run.variant}`.slice(0, 120);
    if (await getEvalRun(db, id)) continue;
    await insertEvalRun(db, {
      id,
      name: run.name,
      datasetId: file.datasetId,
      model: run.model,
      device: run.device,
      dtype: run.dtype,
      variant: run.variant,
      status: "done",
      repeats: run.repeats,
      tier: file.tier,
      source: "reference",
      machine: file.machine,
      datasetHash: file.datasetHash,
    });
    await insertEvalResults(
      db,
      run.results.map((r) => ({ runId: id, traceId: null, ...r })),
    );
    imported++;
  }
  return { ok: true, imported };
};

/** Writes stored runs in the reference format, for sharing (Lab 04's export). */
export const exportReferenceRuns = async (
  db: WorkbenchDb,
  runIds: readonly string[],
  meta: { readonly machine: string; readonly tier: string; readonly recorded: string },
): Promise<ReferenceFile> => {
  const runs = [];
  let dataset = { id: "", hash: "" };
  for (const id of runIds) {
    const run = await getEvalRun(db, id);
    if (!run || run.status !== "done" || !run.datasetHash) continue;
    dataset = { id: run.datasetId, hash: run.datasetHash };
    const results = await listEvalResults(db, id);
    runs.push({
      name: run.name,
      model: run.model,
      device: run.device,
      dtype: run.dtype,
      variant: run.variant,
      repeats: run.repeats,
      results: results.map((r) => ({
        caseId: r.caseId,
        scorer: r.scorer,
        repeat: r.repeat,
        score: r.score,
        note: r.note,
        metrics: EvalMetricsSchema.parse(r.metrics),
      })),
    });
  }
  return ReferenceFileSchema.parse({
    ...meta,
    datasetId: dataset.id,
    datasetHash: dataset.hash,
    runs,
  });
};
