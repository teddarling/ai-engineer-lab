import type { ModelEntry } from "@workbench/core/models";
import { STRATEGIES, type Strategy } from "../draft/strategies.ts";

/**
 * Whether a run thinks. Only models that can, and never under a constraint: it applies
 * from the first token, so the model can't open its thinking.
 */
export const thinksInRun = (
  model: Pick<ModelEntry, "thinking">,
  strategy: Strategy,
  switchedOn: boolean,
): boolean =>
  strategy !== "constrained" &&
  (model.thinking === "always" || (model.thinking === "switch" && switchedOn));

/** What a run tested, as eval_runs.variant: "v2", "v2@t0.7", "v2+think". */
export const runVariant = (
  strategy: Strategy,
  opts: { readonly temperature: number; readonly thinks: boolean },
): string =>
  `${strategy}${opts.temperature ? `@t${opts.temperature}` : ""}${opts.thinks ? "+think" : ""}`;

/** "v2@t0.7+think" → "Prompt v2 (schema in the prompt) · t0.7 · thinking" */
export const variantLabel = (variant: string): string => {
  const [rest = variant, think] = variant.split("+");
  const [id, temperature] = rest.split("@");
  const label = STRATEGIES.find((s) => s.id === id)?.label ?? rest;
  const thought = think === "think" && id !== "constrained" ? "thinking" : "";
  return [label, temperature, thought].filter(Boolean).join(" · ");
};
