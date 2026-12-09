import type { Usage } from "./schemas.ts";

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
