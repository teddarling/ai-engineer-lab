import { runBench, runTtftBench, type BenchReport } from "@workbench/core/engine";
import {
  STARTER_MODEL_ID,
  type BenchResult,
  type CapabilityProfile,
  type ModelEntry,
  type RuntimeChoice,
} from "@workbench/core/models";
import { saveDeviceProfile, type DeviceProfileRow } from "@workbench/db";
import { getDb } from "~/database";
import { getTextEngine } from "~/engines";
import { getTracer } from "~/tracer";

/** What a bench saves: the runs, plus the load time and download size for the lab table. */
export interface SavedBench extends BenchReport {
  readonly loadMs: number;
  readonly downloadBytes: number;
}

/**
 * The bench that sets the tier: the fastest WebGPU run of the starter model. The tier
 * thresholds are speeds for that model, so a run of a bigger model must not lower the
 * tier, and neither must a slow experiment like q8 (the lab shows q8 is slow on WebGPU).
 */
export const tierBench = (saved: readonly DeviceProfileRow[]): BenchResult | undefined => {
  const [latest] = saved
    .filter((p) => p.device === "webgpu" && p.modelId === STARTER_MODEL_ID)
    .toSorted((a, b) => b.tokensPerSec - a.tokensPerSec);
  return latest
    ? {
        model: latest.modelId,
        device: "webgpu",
        dtype: latest.dtype,
        tokensPerSec: latest.tokensPerSec,
      }
    : undefined;
};

/**
 * Loads a model, runs the bench in one trace, and saves the result for this device in
 * device_profiles. The trace is written first, because the saved row links to it.
 */
export const benchAndSave = async (
  model: ModelEntry,
  choice: RuntimeChoice,
  profile: CapabilityProfile,
) => {
  const engine = await getTextEngine(model, choice);
  const loaded = await engine.load();
  if (!loaded.ok) return loaded;

  const tracer = getTracer();
  const outcome = await tracer.span("bench", "app", async (span) => {
    const report = await runBench(engine, { traceContext: span });
    if (!report.ok) span.fail(report.error.message);
    else span.set({ "workbench.bench.median_tokens_per_sec": report.value.medianTokensPerSec });
    return { report, traceId: span.traceId };
  });
  await tracer.flush();
  if (!outcome.report.ok) return outcome.report;

  const bench: SavedBench = {
    ...outcome.report.value,
    loadMs: loaded.value.loadMs,
    downloadBytes: model.dtypes[choice.dtype] ?? 0,
  };
  await saveDeviceProfile(await getDb(), {
    id: outcome.traceId,
    modelId: model.id,
    ...choice,
    tokensPerSec: bench.medianTokensPerSec,
    bench,
    profile,
    traceId: outcome.traceId,
  });
  return { ok: true as const, value: { ...bench, traceId: outcome.traceId } };
};

/** Stretch: time to first token over 10 runs, in one trace. */
export const benchFirstToken = async (model: ModelEntry, choice: RuntimeChoice) => {
  const engine = await getTextEngine(model, choice);
  const loaded = await engine.load();
  if (!loaded.ok) return loaded;
  const tracer = getTracer();
  const report = await tracer.span("bench.ttft", "app", (span) =>
    runTtftBench(engine, { traceContext: span }),
  );
  await tracer.flush();
  return report;
};
