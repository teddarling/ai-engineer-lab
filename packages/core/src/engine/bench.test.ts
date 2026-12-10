import { describe, expect, it } from "vitest";
import { runBench } from "./bench.ts";
import type { TextEngine } from "./text.ts";

/** An engine whose runs take the given decode times. No model needed. */
const fakeEngine = (decodeMs: readonly number[]): TextEngine => {
  let call = 0;
  return {
    id: "fake",
    info: { modelId: "m", family: "qwen3", device: "webgpu", dtype: "q4f16", contextLength: 4096 },
    load: async () => ({ ok: true, value: { loadMs: 0 } }),
    dispose: async () => {},
    stream: () => (async function* () {})(),
    generate: async () => {
      const ms = decodeMs[call++] ?? 1000;
      return {
        ok: true,
        value: {
          text: "…",
          finishReason: "length",
          usage: { inputTokens: 20, outputTokens: 65, totalTokens: 85 },
          ttftMs: 100,
          durationMs: 100 + ms,
        },
      };
    },
  };
};

describe("runBench", () => {
  it("reports the median of 3 runs, so a slow first run (shader compile) doesn't count", async () => {
    // 64 tokens in 3200 ms (20/s), 800 ms (80/s), 640 ms (100/s).
    const report = await runBench(fakeEngine([3200, 800, 640]));
    expect(report.ok && report.value.runs).toHaveLength(3);
    expect(report.ok && report.value.medianTokensPerSec).toBe(80);
  });

  it("stops at the first failed run and returns its error", async () => {
    const failing: TextEngine = {
      ...fakeEngine([]),
      generate: async () => ({
        ok: false,
        error: { code: "generate_failed", message: "device lost" },
      }),
    };
    expect(await runBench(failing)).toMatchObject({ ok: false, error: { message: "device lost" } });
  });
});
