import type { TextEngine } from "@workbench/core/engine";
import type { Result } from "@workbench/core/result";

/** m:ss, as a whole-string regex: the model can write "0:45" and nothing else. */
export const DURATION_REGEX = "\\d:[0-5]\\d";

/**
 * Asks only for the video's length, constrained by a regex instead of a JSON Schema
 * (stretch task, lab 03). A tiny output: a handful of tokens, no parsing beyond "m:ss".
 */
export const askDuration = async (
  engine: TextEngine,
  brief: string,
): Promise<
  Result<{ readonly seconds: number; readonly text: string; readonly outputTokens: number }>
> => {
  const reply = await engine.generate({
    messages: [
      {
        role: "system",
        content: "How long should this video be? Reply with the length only, like 0:45.",
      },
      { role: "user", content: brief },
    ],
    sampling: { temperature: 0, maxNewTokens: 8 },
    constraint: { type: "regex", regex: DURATION_REGEX },
  });
  if (!reply.ok) return reply;
  const match = /^(\d):([0-5]\d)$/.exec(reply.value.text.trim());
  if (!match)
    return {
      ok: false,
      error: { code: "invalid_output", message: `Not m:ss: ${reply.value.text}` },
    };
  return {
    ok: true,
    value: {
      seconds: Number(match[1]) * 60 + Number(match[2]),
      text: reply.value.text.trim(),
      outputTokens: reply.value.usage.outputTokens,
    },
  };
};
