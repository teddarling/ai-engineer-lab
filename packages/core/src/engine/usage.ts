import { ATTR } from "@workbench/tracing";
import type { GenerateResult, Usage } from "./schemas.ts";

/**
 * Counts a generation's tokens. Input is the whole prompt after the chat template
 * (system prompt and role markers included); output is the generated token IDs.
 * Count from IDs, never from text chunks: chunks aren't tokens.
 */
export const countUsage = (counts: {
  readonly inputTokens: number;
  readonly generatedIds: ArrayLike<unknown>;
}): Usage => {
  const outputTokens = counts.generatedIds.length;
  return {
    inputTokens: counts.inputTokens,
    outputTokens,
    totalTokens: counts.inputTokens + outputTokens,
  };
};

/** How much of the model's context window the prompt used, in percent. */
export const contextUsedPct = (inputTokens: number, contextLength: number): number =>
  (inputTokens / contextLength) * 100;

/** How fast a generation ran. Two speeds, because users feel them differently. */
export interface Speed {
  /** Decode: writing the answer, after the first token. */
  readonly outputTokensPerSec: number;
  /** Prefill: reading the prompt, which is most of the wait for the first token. */
  readonly prefillTokensPerSec: number;
}

/** Works out decode and prefill speed from a result's tokens and timings. */
export const speedOf = (result: GenerateResult): Speed => {
  const decodeMs = result.durationMs - result.ttftMs;
  const decoded = result.usage.outputTokens - 1; // the first token is timed by TTFT
  return {
    outputTokensPerSec: decoded > 0 && decodeMs > 0 ? (decoded / decodeMs) * 1000 : 0,
    prefillTokensPerSec: result.ttftMs > 0 ? (result.usage.inputTokens / result.ttftMs) * 1000 : 0,
  };
};

/** The span attributes for one generation: tokens, speed, and context used. */
export const generationAttrs = (
  result: GenerateResult,
  contextLength: number,
): Record<string, number | string> => {
  const speed = speedOf(result);
  return {
    [ATTR.inputTokens]: result.usage.inputTokens,
    [ATTR.outputTokens]: result.usage.outputTokens,
    [ATTR.reasoningTokens]: result.usage.reasoningTokens ?? 0,
    [ATTR.totalTokens]: result.usage.totalTokens,
    [ATTR.ttftMs]: Math.round(result.ttftMs),
    [ATTR.outputTokensPerSec]: Number(speed.outputTokensPerSec.toFixed(1)),
    [ATTR.prefillTokensPerSec]: Number(speed.prefillTokensPerSec.toFixed(1)),
    [ATTR.contextUsedPct]: Number(
      contextUsedPct(result.usage.inputTokens, contextLength).toFixed(2),
    ),
    [ATTR.finishReason]: result.finishReason,
  };
};
