import type { TextEngine } from "@workbench/core/engine";
import type { ModelEntry } from "@workbench/core/models";
import { describe, expect, it } from "vitest";
import { trialLoad } from "./trial.ts";

const model = (id: string) => ({ id, label: id }) as ModelEntry;
const choice = { device: "webgpu", dtype: "q4f16" } as const;
const engine = (id: string, log: string[], fails = false, code = "load_failed") =>
  ({
    load: async () => {
      log.push(`load ${id}`);
      return fails
        ? { ok: false, error: { code, message: "Out of memory" } }
        : { ok: true, value: { loadMs: 1 } };
    },
    generate: async () => ({
      ok: true,
      value: {
        text: "1 2 3",
        finishReason: "stop",
        usage: { inputTokens: 10, outputTokens: 21, reasoningTokens: 0, totalTokens: 31 },
        ttftMs: 100,
        durationMs: 300,
      },
    }),
  }) as unknown as TextEngine;

describe("trialLoad", () => {
  it("returns the measured speed when the model loads and writes", async () => {
    const log: string[] = [];
    const outcome = await trialLoad({
      switchTo: async (m) => engine(m.id, log),
      model: model("big"),
      choice,
    });
    // 20 tokens in 200 ms. The load time is the engine's, without the generation.
    expect(outcome).toEqual({ ok: true, tokensPerSec: 100, loadMs: 1 });
  });

  it("on failure, loads the previous model again and returns the error", async () => {
    const log: string[] = [];
    const outcome = await trialLoad({
      switchTo: async (m) => engine(m.id, log, m.id === "big"),
      model: model("big"),
      choice,
      previous: { model: model("small"), choice },
    });
    expect(outcome).toEqual({ ok: false, error: "Out of memory" });
    expect(log).toEqual(["load big", "load small"]);
  });

  it("a failed download isn't a verdict on the device", async () => {
    const outcome = await trialLoad({
      switchTo: async (m) => engine(m.id, [], true, "download_failed"),
      model: model("big"),
      choice,
    });
    expect(outcome).toMatchObject({ ok: false, downloadFailed: true });
  });
});
