import { z } from "zod";
import type { Dtype } from "./registry.ts";

export const TrialOutcomeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), tokensPerSec: z.number(), loadMs: z.number() }),
  z.object({
    ok: z.literal(false),
    error: z.string(),
    /** The network failed, not the device: not saved, because it proves nothing about fit. */
    downloadFailed: z.boolean().optional(),
  }),
]);
/** The outcome of a trial load on this device: a model loaded and wrote a few tokens, or didn't. */
export type TrialOutcome = z.infer<typeof TrialOutcomeSchema>;

/** Trials share device_profiles with bench runs. `kind` tells them apart. */
const TrialRecordSchema = z.object({ kind: z.literal("trial"), outcome: TrialOutcomeSchema });

/** The part of a device_profiles row these functions read. */
interface SavedRow {
  readonly modelId: string;
  readonly device: string;
  readonly dtype: string;
  readonly bench: unknown;
}

/** One model's weights: what the browser caches. */
export const weightsKey = (modelId: string, dtype: Dtype): string => `${modelId}|${dtype}`;

/** What a trial tested: a failure on WASM says nothing about WebGPU. */
export const trialKey = (modelId: string, device: string, dtype: string): string =>
  `${modelId}|${device}|${dtype}`;

/** The newest trial per model, device, and weights. `rows` are newest first. */
export const latestTrials = (rows: readonly SavedRow[]): Readonly<Record<string, TrialOutcome>> => {
  const latest: Record<string, TrialOutcome> = {};
  for (const row of rows) {
    const trial = TrialRecordSchema.safeParse(row.bench);
    if (trial.success) latest[trialKey(row.modelId, row.device, row.dtype)] ??= trial.data.outcome;
  }
  return latest;
};

/** The bench runs alone. A 24-token trial must never set the tier or show up as a bench. */
export const withoutTrials = <Row extends { readonly bench: unknown }>(
  rows: readonly Row[],
): Row[] => rows.filter((row) => (row.bench as { kind?: unknown } | null)?.kind !== "trial");
