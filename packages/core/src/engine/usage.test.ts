import { describe, expect, it } from "vitest";
import { splitThinking } from "./think.ts";
import { contextUsedPct, countReasoning, countUsage, generationAttrs, speedOf } from "./usage.ts";

// Assessment 01.7c
describe("countUsage", () => {
  it("counts output from generated IDs, and total = input + output", () => {
    const usage = countUsage({ inputTokens: 30, generatedIds: [11n, 12n, 13n, 14n] });
    expect(usage).toEqual({
      inputTokens: 30,
      outputTokens: 4,
      reasoningTokens: 0,
      totalTokens: 34,
    });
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

describe("countReasoning", () => {
  // Qwen3's think tokens. Real ids from its tokenizer.
  const tags = { open: 151667, close: 151668 };
  // <think> a b c </think> \n answer answer
  const ids = [151667n, 11n, 12n, 13n, 151668n, 271n, 21n, 22n];

  // Assessment 02.5b
  it("counts the think block as reasoning, and it's part of the output", () => {
    const reasoningTokens = countReasoning(ids, tags);
    const usage = countUsage({ inputTokens: 40, generatedIds: ids, reasoningTokens });
    expect(usage.reasoningTokens).toBe(5);
    expect(usage.reasoningTokens).toBeGreaterThan(0);
    expect(usage.reasoningTokens ?? 0).toBeLessThanOrEqual(usage.outputTokens);
  });

  it("keeps thinking out of the saved draft text", () => {
    const draft = splitThinking(["<think>\nherbs?\n</think>\n\nThree herbs."]).answer;
    expect(draft).toBe("Three herbs.");
    expect(draft).not.toMatch(/think|herbs\?/);
  });

  it("an unclosed block is all reasoning; no block is none", () => {
    expect(countReasoning([151667n, 11n, 12n], tags)).toBe(3);
    expect(countReasoning([21n, 22n], tags)).toBe(0);
  });
});

describe("truncation", () => {
  // Assessment 02.5c (second half)
  it("flags a draft whose output hit max_new_tokens", () => {
    const cut = {
      text: "",
      finishReason: "length" as const,
      usage: { inputTokens: 1, outputTokens: 400, totalTokens: 401 },
      ttftMs: 1,
      durationMs: 2,
    };
    expect(generationAttrs(cut, 1000)["workbench.truncated"]).toBe(true);
    expect(generationAttrs({ ...cut, finishReason: "stop" }, 1000)["workbench.truncated"]).toBe(
      false,
    );
  });
});
