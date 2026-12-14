import type {
  ChatMessage,
  GenerateResult,
  SamplingParams,
  TextEngine,
} from "@workbench/core/engine";
import type { Result } from "@workbench/core/result";
import type { EvalCase } from "@workbench/evals";
import { getTracer } from "~/tracer";
import { EVAL_CASE_SPAN } from "./run-golden";

/**
 * Runs each case through the engine with the messages you build for it: one trace per
 * case, one case at a time (two at once would only queue on the GPU). `onCase` gets each
 * raw result as it lands, so a panel can update while the run goes on.
 */
export const runEach = async (opts: {
  readonly engine: TextEngine;
  readonly datasetId: string;
  readonly cases: readonly EvalCase[];
  readonly promptVersion: string;
  readonly messages: (c: EvalCase) => readonly ChatMessage[];
  readonly sampling: SamplingParams;
  readonly onCase: (c: EvalCase, result: Result<GenerateResult>) => void;
  readonly signal?: AbortSignal;
}): Promise<void> => {
  const tracer = getTracer();
  for (const c of opts.cases) {
    if (opts.signal?.aborted) break;
    const result = await tracer.span(EVAL_CASE_SPAN, "eval", async (span) => {
      span.set({
        "workbench.dataset": opts.datasetId,
        "workbench.case_id": c.id,
        "workbench.prompt_version": opts.promptVersion,
      });
      span.setInput(c.input);
      const r = await opts.engine.generate({
        messages: [...opts.messages(c)],
        sampling: opts.sampling,
        traceContext: span,
      });
      if (r.ok) span.setOutput(r.value.text);
      else span.fail(r.error.message);
      return r;
    });
    opts.onCase(c, result);
  }
  await tracer.flush();
};
