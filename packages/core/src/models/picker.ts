import { canDownload } from "./preflight.ts";
import type { CapabilityProfile, Tier } from "./profile.ts";
import { REGISTRY, STARTER_MODEL_ID, type Dtype, type ModelEntry } from "./registry.ts";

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
  /** The one the app picks when the user doesn't. Never an opt-in model. */
  readonly isDefault: boolean;
}

const TIERS: readonly Tier[] = ["W", "G1", "G2", "G3"];
const gb = (bytes: number) => `${(bytes / 1e9).toFixed(2)} GB`;

/** One model against the profile. Each check adds a reason; the worst fit wins. */
const judge = (profile: CapabilityProfile, model: ModelEntry): Omit<ModelFit, "isDefault"> => {
  const reasons: string[] = [];
  const onGpu = profile.webgpu.available && !profile.forcedWasm;
  const f16 = onGpu && profile.webgpu.shaderF16;

  // Weights: q4f16 needs shader-f16. Some exports ship nothing else.
  const dtype: Dtype | null = f16 && model.dtypes.q4f16 ? "q4f16" : model.dtypes.q4 ? "q4" : null;
  if (!dtype) {
    reasons.push(
      "This export ships only q4f16 weights, which need shader-f16. This GPU doesn't have it.",
    );
    return { model, fit: "too-big", dtype: null, bytes: null, reasons };
  }
  if (dtype === "q4" && model.dtypes.q4f16) {
    reasons.push(
      `No shader-f16 here, so it uses q4 weights instead of q4f16 (${gb(model.dtypes.q4 ?? 0)}).`,
    );
  }
  const bytes = model.dtypes[dtype] ?? 0;
  let fit: Fit = "good";

  // Tier: one step above this device is slow; two or more won't fit.
  const gap = TIERS.indexOf(model.minTier) - TIERS.indexOf(profile.recommendedTier);
  if (gap === 1) {
    fit = "slow";
    reasons.push(
      model.minTier === "G3"
        ? `Made for G3 machines (${gb(bytes)} of weights). The browser can't report VRAM, so only a trial load can show it fits.`
        : `Made for ${model.minTier} machines; this one is ${profile.recommendedTier}. Expect it to be slow.`,
    );
  } else if (gap >= 2) {
    fit = "too-big";
    reasons.push(`Needs a ${model.minTier} machine; this one is ${profile.recommendedTier}.`);
  }

  // Storage: the download must fit what this site may store.
  const room = canDownload(model, dtype, profile.storage);
  if (!room.ok) {
    fit = "too-big";
    reasons.push(room.error.message);
  }
  if (model.optIn)
    reasons.push(`A ${gb(bytes)} download: you'll be asked to confirm before it starts.`);
  return { model, fit, dtype, bytes, reasons };
};

/**
 * Every text model, judged for this device, with the reasons a person reads. The default
 * is the starter model if it fits well, otherwise the first good model that isn't opt-in.
 * Pure: the same logic could pick models for a server's own hardware.
 */
export const recommendModels = (
  profile: CapabilityProfile,
  registry: readonly ModelEntry[] = REGISTRY,
): readonly ModelFit[] => {
  const judged = registry.filter((m) => m.task === "text-generation").map((m) => judge(profile, m));
  const candidates = judged.filter((j) => j.fit === "good" && !j.model.optIn);
  const pick = candidates.find((j) => j.model.id === STARTER_MODEL_ID) ?? candidates[0];
  return judged.map((j) => ({ ...j, isDefault: j === pick }));
};
