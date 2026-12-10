import type { CapabilityProfile, DeviceFacts, TierAdvice } from "./profile.ts";

/**
 * About 4 GB. GPUs that allow a buffer this big usually have room for the 4B models.
 * Chrome reports "4 GiB" as 4,294,967,292 bytes (4 bytes short), so don't compare with 2 ** 32.
 */
const LARGE_BUFFER = 4_000_000_000;

const BELOW_MINIMUM =
  "This course needs a GPU with 8 GB of VRAM or Apple Silicon with 16 GB. You can still explore speech and embeddings here, but drafting will be very slow.";

const estimate = (tier: TierAdvice["tier"], reasons: readonly string[]): TierAdvice => ({
  tier,
  measured: false,
  reasons,
});

/**
 * Recommends a tier from what detection found, with the reasons as sentences a person
 * can read. Pure: it runs in Node tests, and a server could run it too.
 *
 * Telling the user honestly what their device can do is a product feature. This is
 * an estimate, because the browser can't report VRAM.
 */
export const recommendTier = (facts: DeviceFacts): TierAdvice => {
  if (facts.forcedWasm) {
    return estimate("W", [
      "Force WASM is on, so models run on the CPU. Use it to compare with WebGPU on this machine, then turn it off.",
    ]);
  }
  if (!facts.webgpu.available) {
    return estimate("W", [
      `No WebGPU adapter found, so models would run on the CPU through WASM. ${BELOW_MINIMUM}`,
    ]);
  }
  if (facts.webgpu.isFallbackAdapter) {
    return estimate("W", [
      `Chrome gave a software (fallback) GPU adapter, which can be slower than WASM. ${BELOW_MINIMUM}`,
    ]);
  }
  if (facts.memoryGbHint !== undefined && facts.memoryGbHint < 8) {
    return estimate("W", [
      `The browser reports about ${facts.memoryGbHint} GB of memory. ${BELOW_MINIMUM}`,
    ]);
  }

  const reasons = [
    facts.webgpu.shaderF16
      ? "WebGPU with shader-f16: models can use q4f16 weights, the smallest and usually fastest."
      : "WebGPU without shader-f16: models use q4 weights, which are larger downloads than q4f16.",
  ];
  if (!facts.wasm.threads) {
    reasons.push(
      "WASM threads are off (the page isn't cross-origin isolated), so CPU runs are slower.",
    );
  }
  const large = facts.webgpu.shaderF16 && (facts.webgpu.maxBufferSize ?? 0) >= LARGE_BUFFER;
  reasons.push(
    large
      ? "The GPU allows 4 GiB buffers, which usually means room for 4B models. This is an estimate: the browser can't report VRAM."
      : "This is an estimate: the browser can't report VRAM. Every lesson works at G1.",
  );
  const estimated = estimate(large ? "G2" : "G1", reasons);
  return facts.bench?.device === "webgpu"
    ? withBench(estimated, facts.bench.tokensPerSec)
    : estimated;
};

/** Measured decode speed (tokens/sec, the bench model) below which a tier doesn't hold. */
export const BENCH_THRESHOLDS = { G1: 20, G2: 60 } as const;

/**
 * Turns an estimate into a measurement. The bench can only lower the tier: a fast
 * small model doesn't prove there's room for a 4B one.
 */
const withBench = (advice: TierAdvice, tokensPerSec: number): TierAdvice => {
  const speed = `The bench measured ${tokensPerSec.toFixed(0)} tokens/sec`;
  if (tokensPerSec < BENCH_THRESHOLDS.G1) {
    return {
      tier: "W",
      measured: true,
      reasons: [`${speed}, below the ${BENCH_THRESHOLDS.G1} the course needs. ${BELOW_MINIMUM}`],
    };
  }
  if (advice.tier === "G2" && tokensPerSec < BENCH_THRESHOLDS.G2) {
    return {
      tier: "G1",
      measured: true,
      reasons: [
        ...advice.reasons,
        `${speed}, below the ${BENCH_THRESHOLDS.G2} expected at G2, so this is G1.`,
      ],
    };
  }
  return {
    ...advice,
    measured: true,
    reasons: [...advice.reasons, `${speed}, which backs this tier.`],
  };
};

/** Detection facts plus the tier advice: the profile /setup shows and copies. */
export const toProfile = (facts: DeviceFacts): CapabilityProfile => {
  const advice = recommendTier(facts);
  return { ...facts, recommendedTier: advice.tier, reasons: [...advice.reasons] };
};
