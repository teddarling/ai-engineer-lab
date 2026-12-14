import { SAMPLING_PRESETS, type TextEngine } from "@workbench/core/engine";
import { extractJson, generateObject, repairJson } from "@workbench/core/structured";
import {
  beatCount,
  defineEval,
  durationWithin,
  hasCta,
  loadDataset,
  noEmptyBeats,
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
}>({
  name: "script-plan-json",
  dataset,
  scorers: [
    parses,
    schemaValid(ScriptPlanSchema),
    beatCount({ min: 2, max: 8 }),
    durationWithin({ tolerance: 0.25 }),
    hasCta,
    noEmptyBeats,
  ],
  task: async (c, { engine, strategy }, span) => {
    const result = await generateObject(engine, ScriptPlanSchema, {
      messages: buildJsonMessages(c.input.brief, strategy.prompt),
      strategy: strategy.strategy,
      maxRetries: strategy.retries,
      sampling: SAMPLING_PRESETS.extract,
      tracer: getTracer(),
      traceContext: span,
    });
    const text = result.attempts.at(-1)?.text ?? "";
    // Every attempt counts: retries are paid for, so they're in the metrics too.
    const ms = result.attempts.reduce((sum, a) => sum + a.durationMs, 0);
    const decodeMs = result.attempts.reduce((sum, a) => sum + a.durationMs - a.ttftMs, 0);
    const decoded = result.attempts.reduce((sum, a) => sum + a.usage.outputTokens - 1, 0);
    return {
      text,
      json: result.ok ? result.value : lastJson(text, strategy.strategy === "repair"),
      metrics: {
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        reasoningTokens: result.usage.reasoningTokens ?? 0,
        durationMs: Math.round(ms),
        outputTokensPerSec: decodeMs > 0 ? Number(((decoded / decodeMs) * 1000).toFixed(1)) : 0,
      },
    };
  },
});
