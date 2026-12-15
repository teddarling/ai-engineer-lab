import { finishEvalRun, insertEvalResults, insertEvalRun, type WorkbenchDb } from "@workbench/db";
import type { ActiveSpan, Tracer } from "@workbench/tracing";
import { datasetHash, seedDataset } from "./dataset.ts";
import type { DatasetFile, EvalCase, EvalMetrics, LoadFrom } from "./schemas.ts";
import type { Scorer } from "./scorers.ts";

/** What the task under test hands back for one case. */
export interface TaskOutput {
  readonly text: string;
  readonly json: unknown;
  /** Tokens and speed, summed over every model call the case made (retries included). */
  readonly metrics: EvalMetrics;
  /** The engine failed (not the model): there's no answer to score. */
  readonly error?: string;
}

/** An eval: a dataset, a task to run on each case, and the scorers that judge it. */
export interface EvalDefinition<Context> {
  readonly name: string;
  readonly dataset: DatasetFile;
  /** Runs one case. `context` is what changes between runs: the engine, the strategy. */
  readonly task: (c: EvalCase, context: Context, span: ActiveSpan) => Promise<TaskOutput>;
  readonly scorers: readonly Scorer[];
}

/** Freezes the definition, so a run can't change it halfway. */
export const defineEval = <Context>(def: EvalDefinition<Context>): EvalDefinition<Context> =>
  Object.freeze({ ...def, scorers: Object.freeze([...def.scorers]) });

/**
 * Runs every case, scores it, and stores it: one eval_runs row, then one eval_results
 * row per case × scorer, each linked to the case's trace. Scores and metrics sit side by
 * side; metrics are recorded, never scored. Returns the run id.
 */
export const runEval = async <Context>(
  def: EvalDefinition<Context>,
  opts: {
    readonly db: WorkbenchDb;
    readonly tracer: Tracer;
    readonly context: Context;
    /** What this run is: the model and how it ran, plus the variant (the strategy). */
    readonly run: {
      readonly model: string;
      readonly device: string;
      readonly dtype: string;
      readonly variant: string;
      /** The device tier, so "slow on my laptop" isn't read as "bad model". */
      readonly tier?: string;
      /** What loading the model cost, and from where. */
      readonly loadMs?: number;
      readonly loadFrom?: LoadFrom;
    };
    /** Run every case this many times: one run of a sampled model is noisy. */
    readonly repeats?: number;
    readonly cases?: readonly EvalCase[];
    readonly signal?: { readonly aborted: boolean };
    readonly onCase?: (done: number, total: number) => void;
    /** Why a run ended as "failed". */
    readonly onError?: (message: string) => void;
    readonly newId?: () => string;
  },
): Promise<string> => {
  const runId = opts.newId?.() ?? `run-${Date.now().toString(36)}`;
  const repeats = opts.repeats ?? 1;
  const datasetId = await seedDataset(opts.db, def.dataset);
  await insertEvalRun(opts.db, {
    id: runId,
    name: def.name,
    datasetId,
    status: "running",
    repeats,
    datasetHash: datasetHash(def.dataset),
    ...opts.run,
  });
  const cases = opts.cases ?? def.dataset.cases;
  let done = 0;
  let failed: string | undefined;
  // Repeat by round, so a cancelled run still has every case at least once.
  for (let repeat = 0; repeat < repeats && failed === undefined; repeat++) {
    for (const c of cases) {
      if (opts.signal?.aborted) break;
      const { output, traceId } = await opts.tracer.span("eval.case", "eval", async (span) => {
        span.set({
          "workbench.eval": def.name,
          "workbench.run_id": runId,
          "workbench.case_id": c.id,
          "workbench.repeat": repeat,
        });
        span.setInput(c.input);
        const out = await def.task(c, opts.context, span);
        span.setOutput(out.text);
        if (out.error !== undefined) span.fail(out.error);
        return { output: out, traceId: span.traceId };
      });
      await opts.tracer.flush(); // the trace row must exist before results link to it
      if (output.error !== undefined) {
        failed = output.error;
        break;
      }
      const input = { brief: c.input.brief, text: output.text, json: output.json };
      await insertEvalResults(
        opts.db,
        def.scorers.map((scorer) => {
          const s = scorer(input);
          return {
            runId,
            caseId: c.id,
            scorer: s.name,
            repeat,
            score: s.score,
            note: s.note,
            traceId,
            metrics: output.metrics,
          };
        }),
      );
      opts.onCase?.(++done, cases.length * repeats);
    }
  }
  if (failed !== undefined) opts.onError?.(failed);
  const status = failed !== undefined ? "failed" : opts.signal?.aborted ? "cancelled" : "done";
  await finishEvalRun(opts.db, runId, status);
  return runId;
};
