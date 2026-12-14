import { createModelSwitcher, createWorkerTextEngine } from "@workbench/browser/inference";
import type { TextEngine } from "@workbench/core/engine";
import type { ModelEntry, RuntimeChoice } from "@workbench/core/models";
import { getInferenceClient } from "~/inference-client";
import { getTracer } from "~/tracer";

/**
 * The tab's one text engine, at module scope (outside React, so StrictMode can't load a
 * model twice). Asking for a different model or device disposes the old one first.
 */
const switcher = createModelSwitcher((model, choice) =>
  createWorkerTextEngine({ client: getInferenceClient(), model, ...choice, tracer: getTracer() }),
);

/** The engine for this model, switching (and freeing the old model) if it's a different one. */
export const getTextEngine = (model: ModelEntry, choice: RuntimeChoice): Promise<TextEngine> =>
  switcher.switchTo(model, choice);

/** Frees the current model's memory, if one is loaded. */
export const disposeTextEngine = (): Promise<void> => switcher.dispose();
