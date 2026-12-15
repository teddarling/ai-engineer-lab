import { SAMPLING_PRESETS, type TextEngine } from "@workbench/core/engine";
import { findModel } from "@workbench/core/models";
import { extractJson, generateObject, repairJson } from "@workbench/core/structured";
import {
  beatCount,
  defineEval,
  durationWithin,
  hasCta,
  loadDataset,
  parses,
  schemaValid,
} from "@workbench/evals";
import golden from "../../../../data/briefs.golden.json";
import { buildJsonMessages } from "~/features/draft/prompts";
import { ScriptPlanSchema } from "~/features/draft/script-plan";
import type { STRATEGIES } from "~/features/draft/strategies";
import { getTracer } from "~/tracer";

const dataset = (() => {
  const loaded = loadDataset(golden);
  if (!loaded.ok) throw new Error(loaded.error.message); // a bug in the repo's data
  return loaded.value;
})();

/** Room for a thinking model to reason, then answer. Measured: 1,900 to 3,400 reasoning tokens per brief. */
export const THINKING_BUDGET = 4096;

/** The JSON a scorer should see: the valid plan, or whatever the last reply's JSON was. */
const lastJson = (text: string, repair: boolean): unknown => {
  const found = extractJson(text);
  if (!found.ok) return undefined;
  try {
    return JSON.parse(repair ? repairJson(found.value).text : found.value);
  } catch {
    return undefined;
  }
};

/**
 * script-plan-json: the golden briefs → generateObject → five code scorers. Run once per
 * strategy × model; each run is one row in eval_runs. M02's review labels became code
 * where they could: "too long" is durationWithin, "no call to action" is hasCta.
 */
export const scriptPlanJson = defineEval<{
  readonly engine: TextEngine;
  readonly strategy: (typeof STRATEGIES)[number];
  /** Above 0 the model samples, so repeats can disagree: that's what repeats are for. */
  readonly temperature?: number;
  /** Turn thinking on (models with a switch). Models that always think get it anyway. */
  readonly thinking?: boolean;
}>({
  name: "script-plan-json",
  dataset,
  scorers: [
    parses,
    schemaValid(ScriptPlanSchema),
    beatCount({ min: 2, max: 8 }),
    durationWithin({ tolerance: 0.25 }),
    hasCta,
  ],
  task: async (c, { engine, strategy, temperature, thinking }, span) => {
    // Thinking spends tokens before the answer starts: 2048 wasn't enough for Qwen3 4B Thinking.
    const always = findModel(engine.info.modelId)?.thinking === "always";
    const thinks = always || (!!thinking && strategy.strategy !== "constrained");
    const base = thinks
      ? { ...SAMPLING_PRESETS.extract, maxNewTokens: THINKING_BUDGET }
      : SAMPLING_PRESETS.extract;
    const result = await generateObject(engine, ScriptPlanSchema, {
      messages: buildJsonMessages(c.input.brief, strategy.prompt),
      strategy: strategy.strategy,
      maxRetries: strategy.retries,
      sampling: temperature ? { ...base, temperature, topP: 0.9 } : base,
      thinking: thinks,
      tracer: getTracer(),
      traceContext: span,
    });
    const text = result.attempts.at(-1)?.text ?? "";
    // Every attempt counts: retries are paid for, so they're in the metrics too.
    const ms = result.attempts.reduce((sum, a) => sum + a.durationMs, 0);
    const decodeMs = result.attempts.reduce((sum, a) => sum + a.durationMs - a.ttftMs, 0);
    const decoded = result.attempts.reduce((sum, a) => sum + a.usage.outputTokens - 1, 0);
    // A reply we can score, or a schema we refused, is a result. Anything else is the engine.
    const engineError =
      !result.ok &&
      result.error.code !== "invalid_output" &&
      result.error.code !== "unconstrainable"
        ? { error: result.error.message }
        : {};
    return {
      ...engineError,
      text,
      json: result.ok ? result.value : lastJson(text, strategy.strategy === "repair"),
      metrics: {
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        reasoningTokens: result.usage.reasoningTokens ?? 0,
        durationMs: Math.round(ms),
        ...(result.attempts[0] ? { ttftMs: Math.round(result.attempts[0].ttftMs) } : {}),
        outputTokensPerSec: decodeMs > 0 ? Number(((decoded / decodeMs) * 1000).toFixed(1)) : 0,
      },
    };
  },
});
