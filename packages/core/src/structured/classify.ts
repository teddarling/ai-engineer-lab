import { extractJson } from "./extract.ts";

/**
 * How a reply failed to be the JSON we asked for. Each type points at a different fix:
 * fenced and prose_wrapped → extract the object; trailing_comma → repair it;
 * truncated → a bigger budget or a constraint; think_leak → turn thinking off;
 * wrong_shape → tell the model what was wrong, or constrain it.
 */
export type JsonFailure =
  | "ok"
  | "fenced"
  | "prose_wrapped"
  | "trailing_comma"
  | "truncated"
  | "think_leak"
  | "wrong_shape"
  | "not_json";

/**
 * Labels one raw reply. `isRightShape` says whether a parsed value is what you asked
 * for (for now: has the four keys; in 03-02, a Zod schema). Pure, so it runs on recorded
 * fixtures in tests.
 */
export const classifyJsonFailure = (
  text: string,
  isRightShape: (value: unknown) => boolean,
): JsonFailure => {
  const reply = text.trim();
  // Qwen3 with thinking on writes <think>… before any JSON, and may never get to it.
  if (reply.startsWith("<think>")) return "think_leak";

  const direct = tryParse(reply);
  if (direct.parsed) return isRightShape(direct.value) ? "ok" : "wrong_shape";

  const found = extractJson(reply);
  if (!found.ok) return found.error.code === "unclosed" ? "truncated" : "not_json";

  const inner = tryParse(found.value);
  if (!inner.parsed) return /,\s*[}\]]/.test(found.value) ? "trailing_comma" : "not_json";
  // Extraction would recover it, but a wrong shape is the bigger problem.
  if (!isRightShape(inner.value)) return "wrong_shape";
  return reply.startsWith("```") ? "fenced" : "prose_wrapped";
};

/** The four keys prompt v1 asks for, and nothing else. */
export const hasKeys =
  (keys: readonly string[]) =>
  (value: unknown): boolean =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).toSorted().join() === keys.toSorted().join();

const tryParse = (text: string): { parsed: true; value: unknown } | { parsed: false } => {
  try {
    return { parsed: true, value: JSON.parse(text) };
  } catch {
    return { parsed: false };
  }
};
