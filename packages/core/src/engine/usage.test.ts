import { describe, expect, it } from "vitest";
import { contextUsedPct, countUsage } from "./usage.ts";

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
