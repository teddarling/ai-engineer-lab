import { ATTR, type SpanContext, type Tracer } from "@workbench/tracing";
import { z } from "zod";
import type { AppError } from "../result.ts";
import type { ChatMessage, OutputConstraint, SamplingParams, Usage } from "../engine/schemas.ts";
import type { TextEngine } from "../engine/text.ts";
import { extractJson } from "./extract.ts";
import { formatZodIssues } from "./feedback.ts";
import { repairJson } from "./repair.ts";
import { checkConstrainable } from "./schema-check.ts";

/**
 * "prompt": extract and validate. "repair": also fix the JSON mechanically first.
 * "constrained": the engine can only write JSON that matches the schema (still validated).
 */
export type Strategy = "prompt" | "repair" | "constrained";

/** One call to the model, and what came of it. */
export interface Attempt {
  readonly text: string;
  /** Why it was rejected (Zod issues or a parse error), or undefined if it passed. */
  readonly problem?: string;
  readonly repaired: boolean;
  readonly usage: Usage;
  /** Time to the first token, and in total: decode speed is (outputTokens - 1) / (durationMs - ttftMs). */
  readonly ttftMs: number;
  readonly durationMs: number;
}

/** Never throws on bad model output: either a typed value or every attempt that failed. */
export type GenerateObjectResult<T> = (
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AppError }
) & { readonly attempts: readonly Attempt[]; readonly usage: Usage };

const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0, reasoningTokens: 0, totalTokens: 0 };
const addUsage = (a: Usage, b: Usage): Usage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  reasoningTokens: (a.reasoningTokens ?? 0) + (b.reasoningTokens ?? 0),
  totalTokens: a.totalTokens + b.totalTokens,
});

/**
 * The schema as a constraint. `x-guidance` turns off free whitespace between tokens:
 * with it on, small models can loop on spaces until the token budget runs out (3 of 15
 * golden briefs in the spike). The output is compact JSON, which also costs fewer tokens.
 */
export const toConstraint = (schema: z.ZodType): OutputConstraint => {
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema);
  return {
    type: "json_schema",
    schema: {
      ...jsonSchema,
      "x-guidance": { whitespace_flexible: false, item_separator: ", ", key_separator: ": " },
    },
  };
};

/** Layers 1 and 2: find the JSON, repair it if the strategy allows, then validate. */
const check = <T>(text: string, schema: z.ZodType<T>, strategy: Strategy) => {
  const found = extractJson(text);
  // A cut-off object has no closing brace to find; repair may still close it.
  let json = found.ok ? found.value : text.slice(Math.max(text.indexOf("{"), 0));
  let repaired = false;
  if (strategy === "repair") {
    const fixed = repairJson(json);
    repaired = fixed.fixes.length > 0;
    json = fixed.text;
  }
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    const problem = `Not valid JSON (${error instanceof Error ? error.message : String(error)}).`;
    return { ok: false as const, problem, repaired };
  }
  const parsed = schema.safeParse(value);
  return parsed.success
    ? { ok: true as const, value: parsed.data, repaired }
    : { ok: false as const, problem: formatZodIssues(parsed.error), repaired };
};

/**
 * Asks the engine for a value matching `schema`, in up to 1 + maxRetries calls. A failed
 * attempt is retried with the model's own reply and what was wrong with it (layer 3).
 * Works with any TextEngine, so it runs in the browser now and on a server later.
 *
 * Retries aren't free: each one sends the whole prompt again, plus the bad reply and the
 * feedback, so `usage` is the sum of every attempt. Repair costs no model call at all.
 */
export const generateObject = async <T>(
  engine: TextEngine,
  schema: z.ZodType<T>,
  opts: {
    readonly messages: readonly ChatMessage[];
    readonly strategy: Strategy;
    readonly maxRetries?: number;
    readonly sampling?: SamplingParams;
    /** Let a thinking model think first. Ignored when constrained (the worker turns it off). */
    readonly thinking?: boolean;
    readonly tracer: Tracer;
    readonly traceContext?: SpanContext;
  },
): Promise<GenerateObjectResult<T>> =>
  opts.tracer.span(
    "generateObject",
    "app",
    async (parent) => {
      const maxAttempts = 1 + (opts.maxRetries ?? 2);
      let messages = [...opts.messages];
      let attempts: readonly Attempt[] = [];
      let usage = NO_USAGE;
      parent.set({ "workbench.strategy": opts.strategy });
      const done = (result: GenerateObjectResult<T>) => {
        parent.set({
          "workbench.attempts": attempts.length,
          [ATTR.inputTokens]: usage.inputTokens,
          [ATTR.outputTokens]: usage.outputTokens,
          [ATTR.totalTokens]: usage.totalTokens,
        });
        if (!result.ok) parent.fail(result.error.message);
        return result;
      };

      const constraint = opts.strategy === "constrained" ? toConstraint(schema) : undefined;
      // Refuse up front, with a reason, rather than fail inside the worker.
      const unenforceable = constraint ? checkConstrainable(constraint) : [];
      if (unenforceable.length)
        return done({
          ok: false,
          error: { code: "unconstrainable", message: unenforceable.join(" ") },
          attempts,
          usage,
        });

      while (attempts.length < maxAttempts) {
        // Each attempt is a child span; the engine's "generate" span nests under it.
        const step = await opts.tracer.span(
          "attempt",
          "app",
          async (span) => {
            const reply = await engine.generate({
              messages,
              ...(opts.sampling ? { sampling: opts.sampling } : {}),
              ...(constraint ? { constraint } : {}),
              ...(opts.thinking ? { thinking: true } : {}),
              traceContext: span,
            });
            if (!reply.ok) return reply; // the engine failed, not the model: don't retry
            const checked = check(reply.value.text, schema, opts.strategy);
            const cutOff =
              reply.value.finishReason === "length" ? " Cut off at max_new_tokens." : "";
            // A thinking model can spend the whole budget thinking and never start the answer.
            const outOfBudget =
              reply.value.finishReason === "length" &&
              !reply.value.text.trim() &&
              !!reply.value.reasoning;
            const problem = checked.ok
              ? undefined
              : outOfBudget
                ? `Ran out of budget while thinking (${reply.value.usage.reasoningTokens ?? 0} reasoning tokens): no answer yet.`
                : checked.problem + cutOff;
            span.set({
              "workbench.attempt": attempts.length + 1,
              "workbench.repair_applied": checked.repaired,
              ...(problem ? { "workbench.issues": problem } : {}),
            });
            if (problem) span.fail(problem);
            return {
              ok: true as const,
              text: reply.value.text,
              usage: reply.value.usage,
              ttftMs: reply.value.ttftMs,
              durationMs: reply.value.durationMs,
              checked,
              problem,
              outOfBudget,
            };
          },
          parent,
        );
        if (!step.ok) return done({ ok: false, error: step.error, attempts, usage });

        usage = addUsage(usage, step.usage);
        const attempt = {
          text: step.text,
          problem: step.problem,
          repaired: step.checked.repaired,
          usage: step.usage,
          ttftMs: step.ttftMs,
          durationMs: step.durationMs,
        };
        attempts = [...attempts, attempt];
        if (step.checked.ok) return done({ ok: true, value: step.checked.value, attempts, usage });
        // Retrying with the same budget would only run out again.
        if (step.outOfBudget) break;

        // Layer 3: show the model its reply and exactly what was wrong with it.
        messages = [
          ...opts.messages,
          { role: "assistant", content: step.text },
          {
            role: "user",
            content: `That reply had problems:\n${step.problem}\nReply with the corrected JSON only.`,
          },
        ];
      }
      const last = attempts.at(-1)?.problem ?? "No valid reply.";
      return done({
        ok: false,
        error: {
          code: "invalid_output",
          message: `No valid object after ${attempts.length} attempts. ${last}`,
        },
        attempts,
        usage,
      });
    },
    opts.traceContext,
  );
