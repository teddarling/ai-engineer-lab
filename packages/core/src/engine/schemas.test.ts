import { describe, expect, it } from "vitest";
import { GenerateResultSchema, UsageSchema } from "./schemas.ts";

const usage = { inputTokens: 12, outputTokens: 30, totalTokens: 42 };

describe("UsageSchema", () => {
  it("accepts a missing reasoningTokens", () => {
    expect(UsageSchema.safeParse(usage).success).toBe(true);
  });
  it("rejects negative token counts", () => {
    expect(UsageSchema.safeParse({ ...usage, outputTokens: -1 }).success).toBe(false);
  });
});

describe("GenerateResultSchema", () => {
  const result = { text: "Hi", finishReason: "stop", usage, ttftMs: 120, durationMs: 900 };
  it("accepts a full result", () => {
    expect(GenerateResultSchema.safeParse(result).success).toBe(true);
  });
  it("requires usage", () => {
    const { usage: _, ...withoutUsage } = result;
    expect(GenerateResultSchema.safeParse(withoutUsage).success).toBe(false);
  });
});
