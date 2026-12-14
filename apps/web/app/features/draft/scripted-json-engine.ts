import type { GenerateResult, TextEngine } from "@workbench/core/engine";

const PLAN = JSON.stringify({
  title: "Scripted plan",
  hook: "A scripted hook for the smoke test.",
  beats: [
    { text: "First scripted beat.", seconds: 30 },
    { text: "Second scripted beat.", seconds: 30 },
  ],
  cta: "Follow for more.",
});
/** The most common real failure: fenced, and beats as plain strings. */
const WRONG_SHAPE =
  '```json\n{"title": "Scripted", "hook": "Hook", "beats": ["a", "b"], "cta": "Go"}\n```';

const result = (text: string): GenerateResult => ({
  text,
  finishReason: "stop",
  usage: { inputTokens: 60, outputTokens: 80, reasoningTokens: 0, totalTokens: 140 },
  ttftMs: 5,
  durationMs: 40,
});

/**
 * A scripted engine for Lab 03's smoke test (`?engine=scripted`): no model download.
 * Constrained calls always get a valid plan; other calls alternate a wrong-shape reply
 * and a valid one, so the matrix has passes, failures, and a failing-cases list.
 */
export const createScriptedJsonEngine = (modelId: string): TextEngine => {
  let calls = 0;
  return {
    id: `scripted:${modelId}`,
    info: { modelId, family: "qwen3", device: "wasm", dtype: "q4", contextLength: 4096 },
    load: async () => ({ ok: true, value: { loadMs: 0 } }),
    generate: async (request) => {
      calls += 1;
      const text = request.constraint || calls % 2 === 0 ? PLAN : WRONG_SHAPE;
      return { ok: true, value: result(text) };
    },
    stream: async function* () {},
    dispose: async () => {},
  };
};
