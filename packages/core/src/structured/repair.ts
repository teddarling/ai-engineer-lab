/** A mechanical fix repairJson can make. None of them adds content. */
export type RepairFix = "smart_quotes" | "trailing_commas" | "closing_brace";

/** The repaired text, and which fixes it needed (none means unchanged). */
export interface Repaired {
  readonly text: string;
  readonly fixes: readonly RepairFix[];
}

/**
 * Fixes JSON the way a careful person would without guessing: curly quotes used as JSON
 * quotes, trailing commas, and a missing final `}` after a complete value. It never fills
 * in a missing field or closes a cut-off string: invented content is worse than an honest
 * failure, and the retry (or a person) can do better. Pure, one pass, string-aware.
 */
export const repairJson = (text: string): Repaired => {
  const fixes = new Set<RepairFix>();
  const closers: string[] = []; // what each open { or [ needs
  let out = "";
  let inString = false;
  let closeWith = '"';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (inString) {
      if (ch === "\\") {
        out += ch + (text[++i] ?? "");
      } else if (ch === closeWith) {
        out += '"';
        inString = false;
      } else out += ch; // curly quotes inside a "string" are content: leave them
    } else if (ch === '"' || ch === "“" || ch === "”") {
      if (ch !== '"') fixes.add("smart_quotes");
      closeWith = ch === '"' ? '"' : "”";
      inString = true;
      out += '"';
    } else if (ch === "," && /^\s*[}\]]/.test(text.slice(i + 1))) {
      fixes.add("trailing_commas"); // drop it
    } else {
      if (ch === "{") closers.push("}");
      if (ch === "[") closers.push("]");
      if (ch === "}" || ch === "]") closers.pop();
      out += ch;
    }
  }
  // Only the outer object is open, and the last value is complete: add the brace.
  const rest = out.trimEnd();
  if (!inString && closers.join("") === "}" && /(["\]}\d]|true|false|null)$/.test(rest)) {
    fixes.add("closing_brace");
    return { text: `${rest}}`, fixes: [...fixes] };
  }
  return { text: out, fixes: [...fixes] };
};
