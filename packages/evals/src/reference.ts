import {
  getEvalRun,
  insertEvalRunWithResults,
  listEvalResults,
  type WorkbenchDb,
} from "@workbench/db";
import { z } from "zod";
import { shortHash } from "./dataset.ts";
import { EvalMetricsSchema, LoadFromSchema } from "./schemas.ts";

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
  loadMs: z.number().nonnegative().optional(),
  loadFrom: LoadFromSchema.optional(),
  results: z
    .array(ReferenceResultSchema)
    .min(1)
    .refine(
      (rows) =>
        new Set(rows.map((r) => JSON.stringify([r.caseId, r.scorer, r.repeat]))).size ===
        rows.length,
      "A run lists the same case, scorer, and repeat twice.",
    ),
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
  /** For a machine with no runs yet: why. */
  note: z.string().optional(),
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
  let imported = 0;
  for (const run of file.runs) {
    // The id comes from the content: the same run is imported once, and different runs never collide.
    const id = `ref-${shortHash(JSON.stringify([file.machine, file.recorded, file.datasetHash, run]))}`;
    if (await getEvalRun(db, id)) continue;
    const { results, ...details } = run;
    await insertEvalRunWithResults(
      db,
      {
        ...details,
        id,
        datasetId: file.datasetId,
        status: "done",
        tier: file.tier,
        source: "reference",
        machine: file.machine,
        datasetHash: file.datasetHash,
      },
      results.map((r) => ({ runId: id, traceId: null, ...r })),
    );
    imported++;
  }
  return { ok: true, imported };
};

/**
 * Writes this machine's finished runs in the reference format, for sharing (Lab 04's
 * export). A file has one dataset, so runs from two are refused, not relabeled.
 */
export const exportReferenceRuns = async (
  db: WorkbenchDb,
  runIds: readonly string[],
  meta: { readonly machine: string; readonly tier: string; readonly recorded: string },
): Promise<{ ok: true; file: ReferenceFile } | { ok: false; error: string }> => {
  const runs: ReferenceRun[] = [];
  let dataset: { readonly id: string; readonly hash: string } | undefined;
  for (const id of runIds) {
    const run = await getEvalRun(db, id);
    // Imported runs belong to the machine that made them.
    if (run?.status !== "done" || run.source !== "local" || !run.datasetHash) continue;
    const results = await listEvalResults(db, id);
    if (!results.length) continue;
    if (dataset && dataset.hash !== run.datasetHash)
      return { ok: false, error: "These runs used different datasets. Export one at a time." };
    dataset = { id: run.datasetId, hash: run.datasetHash };
    runs.push({
      name: run.name,
      model: run.model,
      device: run.device,
      dtype: run.dtype,
      variant: run.variant,
      repeats: run.repeats,
      ...(run.loadMs !== null && run.loadFrom
        ? { loadMs: run.loadMs, loadFrom: LoadFromSchema.parse(run.loadFrom) }
        : {}),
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
  if (!dataset) return { ok: false, error: "No finished runs from this machine to export." };
  const file = { ...meta, datasetId: dataset.id, datasetHash: dataset.hash, runs };
  return { ok: true, file: ReferenceFileSchema.parse(file) };
};
