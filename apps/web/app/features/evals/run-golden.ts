import { SAMPLING_PRESETS } from "@workbench/core/engine";
import type { EvalCase } from "@workbench/evals";
import type { TextEngine } from "@workbench/core/engine";
import { getTracer } from "~/tracer";
import { buildDraftMessages, PROMPT_VERSION } from "~/features/draft/prompts";

/** The span name for one case of an eval run. The review queue finds drafts by it. */
export const EVAL_CASE_SPAN = "eval.case";

/**
 * Runs each case through the draft task, one trace per case, one after another (two at
 * once would only queue on the GPU). Checks `signal` between cases, so Cancel stops
 * after the current draft.
 */
export const runCases = async (opts: {
  readonly engine: TextEngine;
  readonly datasetId: string;
  readonly cases: readonly EvalCase[];
  readonly signal: AbortSignal;
  readonly onProgress: (done: number) => void;
}): Promise<void> => {
  const tracer = getTracer();
  let done = 0;
  for (const c of opts.cases) {
    if (opts.signal.aborted) break;
    await tracer.span(EVAL_CASE_SPAN, "eval", async (span) => {
      span.set({
        "workbench.dataset": opts.datasetId,
        "workbench.case_id": c.id,
        "workbench.prompt_version": PROMPT_VERSION,
      });
      span.setInput(c.input);
      const result = await opts.engine.generate({
        messages: [...buildDraftMessages(c.input.brief)],
        sampling: SAMPLING_PRESETS.draft,
        traceContext: span,
      });
      if (result.ok) span.setOutput(result.value.text);
      else span.fail(result.error.message);
    });
    opts.onProgress(++done);
  }
  await tracer.flush();
};
