import type { GenerateRequest, TextEngine } from "@workbench/core/engine";
import { describe, expect, it } from "vitest";
import { askDuration, DURATION_REGEX } from "./duration";

const engineReplying = (text: string) => {
  const requests: GenerateRequest[] = [];
  const engine = {
    generate: async (request: GenerateRequest) => {
      requests.push(request);
      return {
        ok: true as const,
        value: {
          text,
          finishReason: "stop" as const,
          usage: { inputTokens: 30, outputTokens: 4, reasoningTokens: 0, totalTokens: 34 },
          ttftMs: 1,
          durationMs: 2,
        },
      };
    },
  } as unknown as TextEngine;
  return { engine, requests };
};

describe("askDuration (stretch)", () => {
  it("sends a regex constraint and turns m:ss into seconds", async () => {
    const { engine, requests } = engineReplying("1:15");
    const result = await askDuration(engine, "A short reel");
    expect(result).toEqual({ ok: true, value: { seconds: 75, text: "1:15", outputTokens: 4 } });
    expect(requests[0]?.constraint).toEqual({ type: "regex", regex: DURATION_REGEX });
  });

  it("rejects anything that isn't m:ss", async () => {
    const result = await askDuration(engineReplying("about a minute").engine, "x");
    expect(result.ok).toBe(false);
  });
});
