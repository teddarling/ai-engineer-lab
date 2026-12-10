import { z } from "zod";

/**
 * What this device can do, as plain data. The browser fills it in (browser/capabilities),
 * and core reads it (recommendTier, chooseRuntime). It lives in core because a server
 * could read the same profile later, for example in a help desk tool.
 */

/** The course's hardware tiers. W is a reference mode, not a supported setup. */
export const TierSchema = z.enum(["W", "G1", "G2", "G3"]);
export type Tier = z.infer<typeof TierSchema>;

/** Where a model runs. WebGPU is the course's target; WASM is the CPU reference. */
export const DeviceSchema = z.enum(["webgpu", "wasm"]);
export type Device = z.infer<typeof DeviceSchema>;

export const BenchResultSchema = z.object({
  model: z.string(),
  device: DeviceSchema,
  dtype: z.string(),
  /** Median decode speed over the bench runs. */
  tokensPerSec: z.number().min(0),
});
/** A measured speed: the number that turns an estimated tier into a measured one. */
export interface BenchResult extends z.infer<typeof BenchResultSchema> {}

export const CapabilityProfileSchema = z.object({
  webgpu: z.object({
    available: z.boolean(),
    /** adapter.features.has("shader-f16"): q4f16 and fp16 weights are allowed. */
    shaderF16: z.boolean(),
    maxBufferSize: z.number().optional(),
    maxStorageBufferBindingSize: z.number().optional(),
    /** adapter.info fields. Often empty, for privacy. Never base the tier on them. */
    vendor: z.string().optional(),
    architecture: z.string().optional(),
    description: z.string().optional(),
    /** A software adapter can be slower than WASM. */
    isFallbackAdapter: z.boolean().optional(),
  }),
  wasm: z.object({
    simd: z.boolean(),
    /** Threads need SharedArrayBuffer, which needs crossOriginIsolated (COOP/COEP). */
    threads: z.boolean(),
    hardwareConcurrency: z.number(),
  }),
  /** navigator.deviceMemory, if present. Chromium only, and rounded (Chrome 158 reports 32 on a 48 GB Mac). A hint, not a fact. */
  memoryGbHint: z.number().optional(),
  storage: z.object({
    quotaBytes: z.number(),
    usageBytes: z.number(),
    persisted: z.boolean(),
  }),
  bench: BenchResultSchema.optional(),
  forcedWasm: z.boolean(),
  /** The browser's brands and version, so a help request says which browser it was. */
  browser: z.string().optional(),
  recommendedTier: TierSchema,
  /** Shown to the user, in plain language. */
  reasons: z.array(z.string()),
});
/** Everything the app found out about this device, plus the tier it recommends. */
export interface CapabilityProfile extends z.infer<typeof CapabilityProfileSchema> {}

export const DeviceFactsSchema = CapabilityProfileSchema.omit({
  recommendedTier: true,
  reasons: true,
});
/** What detection found, before core turns it into a tier. */
export interface DeviceFacts extends z.infer<typeof DeviceFactsSchema> {}

/** A tier recommendation and the plain-language reasons for it. */
export interface TierAdvice {
  readonly tier: Tier;
  /** True once a bench result backs the tier. Until then it's an estimate. */
  readonly measured: boolean;
  readonly reasons: readonly string[];
}
