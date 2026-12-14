import { err, ok, type Result } from "../result.ts";

/**
 * Finds the first complete JSON object in a model's reply: inside a code fence, after
 * "Sure! Here's your JSON:", wherever it is. A regex can't do this, because a brace can
 * sit inside a string ("hook": "Use {curly} braces"). So it scans character by
 * character, tracking whether it's inside a string, and counts depth only outside one.
 * Pure: text in, the JSON text out (not parsed yet).
 */
export const extractJson = (text: string): Result<string> => {
  const start = text.indexOf("{");
  if (start === -1)
    return err({ code: "no_object", message: "There's no JSON object in the reply." });
  // If the first object never closes, every later brace is inside it: don't fall back to
  // a nested object (one beat), or a cut-off reply would look like a complete one.
  const end = matchingBrace(text, start);
  if (end === -1)
    return err({
      code: "unclosed",
      message: "The JSON object never closes. The reply was probably cut off.",
    });
  return ok(text.slice(start, end + 1));
};

/** The index of the brace that closes the one at `start`, or -1 if it never closes. */
const matchingBrace = (text: string, start: number): number => {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++; // skip the escaped character, so \" doesn't end the string
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
};
