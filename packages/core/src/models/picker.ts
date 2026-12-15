import { atReportingCap, canDownload, DOWNLOAD_MARGIN, REPORTED_FREE_CAP } from "./preflight.ts";
import type { CapabilityProfile, Tier } from "./profile.ts";
import { REGISTRY, STARTER_MODEL_ID, type Dtype, type ModelEntry } from "./registry.ts";
import { trialKey, weightsKey, type TrialOutcome } from "./trials.ts";

/** How well a model fits this device. */
export type Fit = "good" | "slow" | "too-big";

/** One model, judged for this device: the weights it would use, and why it fits or not. */
export interface ModelFit {
  readonly model: ModelEntry;
  readonly fit: Fit;
  /** The weights it would download here, or null when none can run. */
  readonly dtype: Dtype | null;
  readonly bytes: number | null;
  /** Written for the person choosing, not for a log. */
  readonly reasons: readonly string[];
  /** The weights are already in this browser: no download, no more storage. */
  readonly cached: boolean;
  /** A trial load could run: there are weights for this GPU. Estimates advise, they never forbid. */
  readonly canTry: boolean;
  /** The one the app picks when the user doesn't. Never an opt-in model. */
  readonly isDefault: boolean;
}

/** What this browser already knows. The caller looks it up, so the logic here stays pure. */
export interface KnownOnDevice {
  /** weightsKey() of every download that is complete. */
  readonly cached?: ReadonlySet<string>;
  /** The newest trial per trialKey(). */
  readonly trials?: Readonly<Record<string, TrialOutcome>>;
}

/** Below this decode speed a 200-token plan takes over 20 seconds. */
export const SLOW_TOKENS_PER_SEC = 10;

const TIERS: readonly Tier[] = ["W", "G1", "G2", "G3"];
const gb = (bytes: number) => `${(bytes / 1e9).toFixed(2)} GB`;

/** One model against the profile. Each check adds a reason; the worst fit wins. */
const judge = (
  profile: CapabilityProfile,
  model: ModelEntry,
  known: KnownOnDevice,
): Omit<ModelFit, "isDefault"> => {
  const reasons: string[] = [];
  const onGpu = profile.webgpu.available && !profile.forcedWasm;
  const f16 = onGpu && profile.webgpu.shaderF16;

  // Weights: q4f16 needs shader-f16. Some exports ship nothing else.
  const dtype: Dtype | null = f16 && model.dtypes.q4f16 ? "q4f16" : model.dtypes.q4 ? "q4" : null;
  if (!dtype) {
    reasons.push(
      profile.forcedWasm
        ? "This export ships only q4f16 weights, which need WebGPU. Turn off Force WASM to run it."
        : "This export ships only q4f16 weights, which need shader-f16. This GPU doesn't have it.",
    );
    return {
      model,
      fit: "too-big",
      dtype: null,
      bytes: null,
      reasons,
      cached: false,
      canTry: false,
    };
  }
  if (dtype === "q4" && model.dtypes.q4f16) {
    reasons.push(
      `No shader-f16 here, so it uses q4 weights instead of q4f16 (${gb(model.dtypes.q4 ?? 0)}).`,
    );
  }
  const bytes = model.dtypes[dtype] ?? 0;
  const cached = known.cached?.has(weightsKey(model.id, dtype)) ?? false;
  const trial = known.trials?.[trialKey(model.id, onGpu ? "webgpu" : "wasm", dtype)];
  let fit: Fit = "good";

  // A trial is a measurement, so it outranks the tier, which is only an estimate. Without
  // one: a tier one step above this device is slow, and two or more probably won't fit.
  const gap = TIERS.indexOf(model.minTier) - TIERS.indexOf(profile.recommendedTier);
  if (trial?.ok) {
    // loadMs is 0 when the model was already in memory: then there's no load time to report.
    const load = trial.loadMs ? ` after loading in ${(trial.loadMs / 1000).toFixed(1)} s` : "";
    reasons.push(`A trial load wrote ${trial.tokensPerSec.toFixed(0)} tokens/sec${load}.`);
    if (trial.tokensPerSec < SLOW_TOKENS_PER_SEC) {
      fit = "slow";
      reasons.push(`That's about ${Math.round(200 / trial.tokensPerSec)} s for one plan.`);
    }
  } else if (trial) {
    fit = "too-big";
    reasons.push(
      `A trial load failed on this device: ${trial.error}`,
      `You can try again. If it ran out of memory, close other GPU-heavy tabs and apps first.`,
    );
  } else if (gap >= 2) {
    fit = "too-big";
    reasons.push(
      `Made for ${model.minTier} machines; this one looks like ${profile.recommendedTier}. You don't need it: every lesson works on smaller models. That's an estimate, so you can still try it.`,
    );
  } else if (gap === 1) {
    fit = "slow";
    reasons.push(
      model.minTier === "G3"
        ? `Made for G3 machines (${gb(bytes)} of weights). The browser can't report VRAM, so only a trial load can show it fits.`
        : `Made for ${model.minTier} machines; this one is ${profile.recommendedTier}. Expect it to be slow.`,
    );
  }

  // Storage: only a model that still has to download needs room.
  const room = canDownload(model, dtype, profile.storage, cached);
  const needed = bytes * DOWNLOAD_MARGIN;
  if (!room.ok) {
    fit = "too-big";
    reasons.push(room.error.message);
  } else if (!cached && needed > REPORTED_FREE_CAP && atReportingCap(profile.storage)) {
    reasons.push(
      `Chrome never reports more than 10 GiB free, so it can't confirm there's room. Check that your disk has ${gb(needed)} free.`,
    );
  }
  if (cached) reasons.push(`Already downloaded (${gb(bytes)}).`);
  else if (model.optIn || fit === "too-big")
    reasons.push(`A ${gb(bytes)} download: you'll be asked to confirm before it starts.`);
  return { model, fit, dtype, bytes, reasons, cached, canTry: true };
};

/**
 * Every text model, judged for this device, with the reasons a person reads. The default
 * is the starter model if it fits well, otherwise the first good model that isn't opt-in.
 * Pure: the same logic could pick models for a server's own hardware.
 */
export const recommendModels = (
  profile: CapabilityProfile,
  registry: readonly ModelEntry[] = REGISTRY,
  known: KnownOnDevice = {},
): readonly ModelFit[] => {
  const judged = registry
    .filter((m) => m.task === "text-generation")
    .map((m) => judge(profile, m, known));
  const candidates = judged.filter((j) => j.fit === "good" && !j.model.optIn);
  const pick = candidates.find((j) => j.model.id === STARTER_MODEL_ID) ?? candidates[0];
  return judged.map((j) => ({ ...j, isDefault: j === pick }));
};

/** What preflight decided: go, go with a warning, or don't. With the reasons, for a person. */
export interface Preflight {
  readonly status: "ok" | "warn" | "block";
  readonly reasons: readonly string[];
  readonly canTry: boolean;
}

const STATUS = { good: "ok", slow: "warn", "too-big": "block" } as const;

/**
 * Before a big download: does this model fit here? The same judgment as the picker, so the
 * two can't disagree. Storage and weights block; a tier the browser can't confirm (G3)
 * warns until a trial load proves it; a failed trial blocks. A block is advice: whenever
 * there are weights this GPU can run, the learner can try anyway. Pure.
 */
export const preflight = (
  model: ModelEntry,
  profile: CapabilityProfile,
  known: KnownOnDevice = {},
): Preflight => {
  const [fit] = recommendModels(profile, [model], known);
  return fit
    ? { status: STATUS[fit.fit], reasons: fit.reasons, canTry: fit.canTry }
    : { status: "block", reasons: ["Not a text model."], canTry: false };
};
