import { createWorkerTextEngine } from "@workbench/browser/inference";
import type { TextEngine } from "@workbench/core/engine";
import type { ModelEntry, RuntimeChoice } from "@workbench/core/models";
import { getInferenceClient } from "~/inference-client";
import { getTracer } from "~/tracer";

let current: { readonly key: string; readonly engine: TextEngine } | undefined;

/**
 * The tab's text engine, at module scope (outside React, so StrictMode can't load a
 * model twice). Asking for a different model or device disposes the old one first:
 * two models at once can run a G1 machine out of GPU memory.
 */
export const getTextEngine = async (
  model: ModelEntry,
  choice: RuntimeChoice,
): Promise<TextEngine> => {
  const key = `${model.id}|${choice.device}|${choice.dtype}`;
  if (current?.key === key) return current.engine;
  await current?.engine.dispose();
  const engine = createWorkerTextEngine({
    client: getInferenceClient(),
    model,
    ...choice,
    tracer: getTracer(),
  });
  current = { key, engine };
  return engine;
};

/** Frees the current model's memory, if one is loaded. */
export const disposeTextEngine = async (): Promise<void> => {
  await current?.engine.dispose();
  current = undefined;
};
