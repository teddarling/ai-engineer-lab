/** The tokens the template and system prompt add on top of what was written. */
export interface PromptOverhead {
  readonly overheadTokens: number;
  /** Share of the whole prompt, in percent. */
  readonly overheadPct: number;
}

/**
 * Hidden tokens: role markers, special tokens, and the system prompt are input tokens
 * nobody typed, and every call pays for them. Never negative.
 */
export const promptOverhead = (counts: {
  readonly totalInputTokens: number;
  readonly contentTokens: number;
}): PromptOverhead => {
  const overheadTokens = Math.max(counts.totalInputTokens - counts.contentTokens, 0);
  return {
    overheadTokens,
    overheadPct: counts.totalInputTokens > 0 ? (overheadTokens / counts.totalInputTokens) * 100 : 0,
  };
};
