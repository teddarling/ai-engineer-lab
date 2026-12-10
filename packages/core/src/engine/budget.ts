import { err, ok, type Result } from "../result.ts";

/**
 * Checks that the prompt plus the tokens we'll let the model write fit in its context
 * window. Count with the model's own tokenizer: never estimate from words or
 * characters, and never reuse another model's count.
 */
export const fitsContext = (
  inputTokens: number,
  contextLength: number,
  maxNewTokens: number,
): Result<{ readonly spareTokens: number }> => {
  const spareTokens = contextLength - inputTokens - maxNewTokens;
  return spareTokens >= 0
    ? ok({ spareTokens })
    : err({
        code: "context_full",
        message: `The prompt is ${inputTokens} tokens and the answer may use ${maxNewTokens}, but the model reads at most ${contextLength}. Shorten the brief or the system prompt.`,
      });
};
