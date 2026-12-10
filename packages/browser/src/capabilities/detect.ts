import type { DeviceFacts } from "@workbench/core/models";

/** A tiny WASM module that uses a SIMD instruction. If it compiles, SIMD works. */
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

/** Chromium's extra navigator fields. Other browsers don't have them, so both are optional. */
interface ChromiumNavigator extends Navigator {
  readonly deviceMemory?: number;
  readonly userAgentData?: { readonly brands: readonly { brand: string; version: string }[] };
}

const browserName = (nav: ChromiumNavigator): string | undefined =>
  nav.userAgentData?.brands
    .filter((b) => !b.brand.includes("Not"))
    .map((b) => `${b.brand} ${b.version}`)
    .join(", ");

/**
 * Finds out what this browser and device can do. It only reads facts; core's
 * recommendTier() decides what they mean. Call it from a clientLoader or an effect,
 * never at module scope: none of these APIs exist at build time.
 *
 * The browser can't report VRAM, so the facts are hints: adapter limits and features,
 * thread count, a capped memory hint. Lesson 01-04 adds a measurement.
 */
export const detectCapabilities = async (opts: {
  readonly forcedWasm: boolean;
}): Promise<DeviceFacts> => {
  const nav = navigator as ChromiumNavigator;

  // Ask for the high-performance adapter, so dual-GPU laptops pick the discrete GPU.
  const adapter = await nav.gpu?.requestAdapter({ powerPreference: "high-performance" });
  const estimate = await nav.storage?.estimate?.();

  return {
    webgpu: adapter
      ? {
          available: true,
          shaderF16: adapter.features.has("shader-f16"),
          maxBufferSize: adapter.limits.maxBufferSize,
          maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
          // Often empty, for privacy. Shown so you can spot the wrong GPU, never used for the tier.
          vendor: adapter.info.vendor || undefined,
          architecture: adapter.info.architecture || undefined,
          description: adapter.info.description || undefined,
          isFallbackAdapter: adapter.info.isFallbackAdapter,
        }
      : { available: false, shaderF16: false },
    wasm: {
      simd: WebAssembly.validate(SIMD_PROBE),
      threads: crossOriginIsolated && typeof SharedArrayBuffer !== "undefined",
      hardwareConcurrency: nav.hardwareConcurrency,
    },
    memoryGbHint: nav.deviceMemory,
    storage: {
      quotaBytes: estimate?.quota ?? 0,
      usageBytes: estimate?.usage ?? 0,
      persisted: (await nav.storage?.persisted?.()) ?? false,
    },
    forcedWasm: opts.forcedWasm,
    browser: browserName(nav),
  };
};
