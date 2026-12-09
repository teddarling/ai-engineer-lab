import type { Tier } from "./profile.ts";
import type { Dtype, ModelEntry } from "./registry.ts";

const TIER_ORDER: readonly Tier[] = ["W", "G1", "G2", "G3"];

/** True when a device at `tier` meets a model's minimum tier. */
export const meetsTier = (tier: Tier, minTier: Tier): boolean =>
  TIER_ORDER.indexOf(tier) >= TIER_ORDER.indexOf(minTier);

/** One model in the pack, at the dtype this device will use. */
export interface PackEntry {
  readonly id: string;
  readonly label: string;
  readonly dtype: Dtype;
  readonly bytes: number;
}

/** The model pack for a tier: every model the course downloads, and the total. */
export interface ModelPack {
  readonly tier: Tier;
  readonly models: readonly PackEntry[];
  readonly totalBytes: number;
}

/**
 * The models the course uses at a tier and their total download size. /setup shows
 * this before anything downloads, so a learner on a metered connection knows what
 * they're signing up for. `dtypeFor` picks each model's weights for this device.
 */
export const modelPack = (
  tier: Tier,
  registry: readonly ModelEntry[],
  dtypeFor: (model: ModelEntry) => Dtype,
): ModelPack => {
  const models = registry
    .filter((m) => m.inPack && meetsTier(tier, m.minTier))
    .flatMap((m) => {
      const dtype = dtypeFor(m);
      const bytes = m.dtypes[dtype];
      return bytes === undefined ? [] : [{ id: m.id, label: m.label, dtype, bytes }];
    });
  return { tier, models, totalBytes: models.reduce((sum, m) => sum + m.bytes, 0) };
};
