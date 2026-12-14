import type {
  ChatMessage,
  GenerateResult,
  SamplingParams,
  TextEngine,
} from "@workbench/core/engine";
import type { Result } from "@workbench/core/result";
import type { EvalCase } from "@workbench/evals";
import type { ActiveSpan } from "@workbench/tracing";
import { getTracer } from "~/tracer";
import { EVAL_CASE_SPAN } from "./run-golden";

/**
 * Runs `run` once per case, each inside its own eval.case trace, one case at a time (two
 * at once would only queue on the GPU). Checks `signal` between cases.
 */
export const forEachCase = async (opts: {
  readonly datasetId: string;
  readonly cases: readonly EvalCase[];
  readonly promptVersion: string;
  readonly run: (c: EvalCase, span: ActiveSpan) => Promise<void>;
  readonly signal?: AbortSignal;
}): Promise<void> => {
  const tracer = getTracer();
  for (const c of opts.cases) {
    if (opts.signal?.aborted) break;
    await tracer.span(EVAL_CASE_SPAN, "eval", async (span) => {
      span.set({
        "workbench.dataset": opts.datasetId,
        "workbench.case_id": c.id,
        "workbench.prompt_version": opts.promptVersion,
      });
      span.setInput(c.input);
      await opts.run(c, span);
    });
  }
  await tracer.flush();
};

/**
 * Sends each case to the engine with the messages you build for it, and hands `onCase`
 * each raw result as it lands, so a panel can update while the run goes on.
 */
export const runEach = (opts: {
  readonly engine: TextEngine;
  readonly datasetId: string;
  readonly cases: readonly EvalCase[];
  readonly promptVersion: string;
  readonly messages: (c: EvalCase) => readonly ChatMessage[];
  readonly sampling: SamplingParams;
  readonly onCase: (c: EvalCase, result: Result<GenerateResult>) => void;
  readonly signal?: AbortSignal;
}): Promise<void> =>
  forEachCase({
    ...opts,
    run: async (c, span) => {
      const r = await opts.engine.generate({
        messages: [...opts.messages(c)],
        sampling: opts.sampling,
        traceContext: span,
      });
      if (r.ok) span.setOutput(r.value.text);
      else span.fail(r.error.message);
      opts.onCase(c, r);
    },
  });
