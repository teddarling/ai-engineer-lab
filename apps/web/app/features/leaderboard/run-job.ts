import { listCachedWeights } from "@workbench/browser/inference";
import { findModel, weightsKey } from "@workbench/core/models";
import { runEval, type LoadFrom } from "@workbench/evals";
import { getDb } from "~/database";
import { getTextEngine } from "~/engines";
import { scriptPlanJson } from "~/evals/script-plan-json";
import { createScriptedJsonEngine } from "~/features/draft/scripted-json-engine";
import { STRATEGIES } from "~/features/draft/strategies";
import { runVariant } from "~/features/evals/variant";
import { getTracer } from "~/tracer";
import { casesFor } from "./cases";
import type { Job } from "./queue";

/** Where a scripted (no model) run says it ran, so it never passes for a real result. */
export const SCRIPTED_DEVICE = "scripted";

/** Loads the job's model and runs it as one stored eval run. */
export const runJob = async (
  job: Job,
  opts: {
    readonly scripted: boolean;
    readonly tier: string;
    readonly signal: AbortSignal;
    readonly onProgress: (done: number) => void;
    readonly onNote: (note: string | null) => void;
  },
): Promise<{ status: "done" | "failed" | "cancelled"; error?: string }> => {
  const model = findModel(job.modelId);
  const strategy = STRATEGIES.find((s) => s.id === job.strategy);
  if (!model || !strategy) return { status: "failed", error: "Unknown model or strategy." };
  const { device, dtype } = job;
  const wasOnDisk =
    opts.scripted || (await listCachedWeights([model])).has(weightsKey(model.id, dtype));

  opts.onNote(`Loading ${model.label}…`);
  const engine = opts.scripted
    ? createScriptedJsonEngine(model.id)
    : await getTextEngine(model, { device, dtype });
  const loaded = await engine.load((p) =>
    opts.onNote(
      `${wasOnDisk ? "Loading" : "Downloading"} ${model.label}: ${Math.round((p.loaded / Math.max(p.total, 1)) * 100)}%`,
    ),
  );
  opts.onNote(null);
  if (!loaded.ok) return { status: "failed", error: loaded.error.message };
  const { loadMs } = loaded.value;
  const loadFrom: LoadFrom = loadMs === 0 ? "memory" : wasOnDisk ? "cache" : "download";
  if (loadFrom === "download") await navigator.storage.persist?.();
  if (opts.signal.aborted) return { status: "cancelled" };

  let error: string | undefined;
  await runEval(scriptPlanJson, {
    db: await getDb(),
    tracer: getTracer(),
    context: { engine, strategy, temperature: job.temperature, thinking: job.thinks },
    run: {
      model: model.id,
      device: opts.scripted ? SCRIPTED_DEVICE : device,
      dtype,
      variant: runVariant(job.strategy, { temperature: job.temperature, thinks: job.thinks }),
      tier: opts.tier,
      loadMs,
      loadFrom,
    },
    cases: casesFor(job.cases),
    repeats: job.repeats,
    signal: opts.signal,
    onCase: opts.onProgress,
    onError: (message) => (error = message),
  });
  if (error !== undefined) return { status: "failed", error };
  return { status: opts.signal.aborted ? "cancelled" : "done" };
};
