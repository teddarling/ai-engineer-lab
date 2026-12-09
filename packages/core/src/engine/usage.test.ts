import { describe, expect, it } from "vitest";
import { contextUsedPct, countUsage, generationAttrs, speedOf } from "./usage.ts";

// Assessment 01.7c
describe("countUsage", () => {
  it("counts output from generated IDs, and total = input + output", () => {
    const usage = countUsage({ inputTokens: 30, generatedIds: [11n, 12n, 13n, 14n] });
    expect(usage).toEqual({ inputTokens: 30, outputTokens: 4, totalTokens: 34 });
  });

  it("counts an empty generation as zero output tokens", () => {
    expect(countUsage({ inputTokens: 5, generatedIds: [] }).totalTokens).toBe(5);
  });
});

describe("contextUsedPct", () => {
  it("is input tokens over the registry's context length", () => {
    expect(contextUsedPct(4096, 40_960)).toBeCloseTo(10);
  });
});

describe("speedOf", () => {
  const result = {
    text: "",
    finishReason: "stop" as const,
    usage: { inputTokens: 100, outputTokens: 65, totalTokens: 165 },
    ttftMs: 200,
    durationMs: 1_000,
  };
  it("separates decode speed from prefill speed", () => {
    // 64 tokens after the first, in 800 ms; 100 prompt tokens before the first, in 200 ms.
    expect(speedOf(result)).toEqual({ outputTokensPerSec: 80, prefillTokensPerSec: 500 });
  });
  it("is zero, not NaN, for a one-token answer", () => {
    expect(
      speedOf({ ...result, usage: { ...result.usage, outputTokens: 1 } }).outputTokensPerSec,
    ).toBe(0);
  });
  it("puts tokens, speed, and context used on the span", () => {
    expect(generationAttrs(result, 1000)).toMatchObject({
      "gen_ai.usage.input_tokens": 100,
      "workbench.usage.total_tokens": 165,
      "workbench.output_tokens_per_sec": 80,
      "workbench.context_used_pct": 10,
    });
  });
});
