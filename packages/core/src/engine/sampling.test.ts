import { describe, expect, it } from "vitest";
import { SamplingParamsSchema } from "./schemas.ts";

describe("SamplingParamsSchema", () => {
  // Assessment 02.6
  it("rejects top_p above 1 and a negative temperature", () => {
    expect(SamplingParamsSchema.safeParse({ topP: 1.2 }).success).toBe(false);
    expect(SamplingParamsSchema.safeParse({ temperature: -0.1 }).success).toBe(false);
  });

  it("accepts greedy decoding and a repetition penalty", () => {
    expect(SamplingParamsSchema.safeParse({ temperature: 0, repetitionPenalty: 1.1 }).success).toBe(
      true,
    );
  });
});
