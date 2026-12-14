import type { z } from "zod";

/** A scorer's verdict: 0 to 1 (code scorers give 0 or 1), and a short reason. */
export interface Score {
  readonly name: string;
  readonly score: number;
  readonly note: string;
}

/** What every scorer sees for one case. */
export interface ScorerInput {
  readonly brief: string;
  /** The model's final reply, raw. */
  readonly text: string;
  /** The reply's JSON, if it had any that parsed (before any schema check). */
  readonly json: unknown;
}

/** An ordinary function: input in, score out. Tested with ordinary unit tests, no model. */
export type Scorer = (input: ScorerInput) => Score;

const pass = (name: string, note = ""): Score => ({ name, score: 1, note });
const fail = (name: string, note: string): Score => ({ name, score: 0, note });
const field = (json: unknown, key: string): unknown =>
  typeof json === "object" && json !== null ? (json as Record<string, unknown>)[key] : undefined;

/** The reply contained JSON that parses. */
export const parses: Scorer = ({ json }) =>
  json === undefined ? fail("parses", "no JSON that parses") : pass("parses");

/** The JSON matches the schema. The note says how many issues, not just "no". */
export const schemaValid =
  (schema: z.ZodType): Scorer =>
  ({ json }) => {
    if (json === undefined) return fail("schemaValid", "no JSON");
    const parsed = schema.safeParse(json);
    return parsed.success
      ? pass("schemaValid")
      : fail(
          "schemaValid",
          `${parsed.error.issues.length} issue(s): ${parsed.error.issues[0]?.message}`,
        );
  };

/** Between min and max beats ("too many points" from the M02 reviews). */
export const beatCount =
  (range: { readonly min: number; readonly max: number }): Scorer =>
  ({ json }) => {
    const beats = field(json, "beats");
    if (!Array.isArray(beats)) return fail("beatCount", "no beats array");
    return beats.length >= range.min && beats.length <= range.max
      ? pass("beatCount", `${beats.length} beats`)
      : fail("beatCount", `${beats.length} beats, want ${range.min}–${range.max}`);
  };

/** "60-second video" → 60. Briefs that don't say get the default. */
export const secondsInBrief = (brief: string, fallback = 60): number =>
  Number(/(\d+)[- ]?(?:second|sec\b|s\b)/i.exec(brief)?.[1] ?? fallback);

/** The beats add up to the length the brief asked for, give or take `tolerance` ("too long"). */
export const durationWithin =
  (opts: { readonly targetSeconds?: number; readonly tolerance: number }): Scorer =>
  ({ json, brief }) => {
    const beats = field(json, "beats");
    const seconds = Array.isArray(beats)
      ? beats.map((b) => field(b, "seconds")).filter((s): s is number => typeof s === "number")
      : [];
    if (seconds.length === 0) return fail("durationWithin", "no beat lengths");
    const total = seconds.reduce((a, b) => a + b, 0);
    const target = opts.targetSeconds ?? secondsInBrief(brief);
    return Math.abs(total - target) <= target * opts.tolerance
      ? pass("durationWithin", `${total}s of ${target}s`)
      : fail("durationWithin", `${total}s, want ${target}s ±${Math.round(opts.tolerance * 100)}%`);
  };

/** There's a call to action ("no call to action" from the M02 reviews). */
export const hasCta: Scorer = ({ json }) => {
  const cta = field(json, "cta");
  return typeof cta === "string" && cta.trim().length >= 3
    ? pass("hasCta")
    : fail("hasCta", "no call to action");
};

/** Every beat says something: no empty or whitespace-only text (stretch task, lab 03). */
export const noEmptyBeats: Scorer = ({ json }) => {
  const beats = field(json, "beats");
  if (!Array.isArray(beats)) return fail("noEmptyBeats", "no beats array");
  const empty = beats.filter((b) => {
    const text = field(b, "text");
    return typeof text !== "string" || text.trim().length === 0;
  }).length;
  return empty === 0 ? pass("noEmptyBeats") : fail("noEmptyBeats", `${empty} empty beat(s)`);
};
