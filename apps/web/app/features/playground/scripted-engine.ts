import type { GenerateChunk, TextEngine } from "@workbench/core/engine";
import type { RenderedPrompt } from "@workbench/browser/worker";

/**
 * A scripted engine for the lab's smoke test (`?engine=scripted`): no model download,
 * the same TextEngine interface. Each run writes a short, numbered draft as a few chunks.
 */
export const createScriptedEngine = (modelId: string): TextEngine => {
  let run = 0;
  const stream: TextEngine["stream"] = async function* (request) {
    run += 1;
    const text = `Scripted draft ${run} at temperature ${request.sampling?.temperature ?? 0}.`;
    const words = text.split(" ");
    for (const word of words) yield { type: "token", text: `${word} ` } satisfies GenerateChunk;
    yield {
      type: "done",
      result: {
        text,
        finishReason: "stop",
        usage: {
          inputTokens: 40,
          outputTokens: words.length,
          reasoningTokens: 0,
          totalTokens: 40 + words.length,
        },
        ttftMs: 5,
        durationMs: 20,
      },
    };
  };
  return {
    id: `scripted:${modelId}`,
    info: { modelId, family: "qwen3", device: "wasm", dtype: "q4", contextLength: 4096 },
    load: async () => ({ ok: true, value: { loadMs: 0 } }),
    generate: async () => ({
      ok: false,
      error: { code: "unsupported", message: "Scripted engines only stream." },
    }),
    stream,
    dispose: async () => {},
  };
};

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** A scripted template, so "Show template" works without a tokenizer download. */
export const scriptedRender = (
  messages: readonly { role: string; content: string }[],
): RenderedPrompt => {
  const text =
    messages.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>`).join("\n") +
    "\n<|im_start|>assistant\n";
  return {
    text,
    inputTokens: words(text) + messages.length * 3 + 3,
    contentTokens: messages.reduce((n, m) => n + words(m.content), 0),
  };
};
