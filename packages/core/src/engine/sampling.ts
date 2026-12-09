import type { SamplingParams } from "./schemas.ts";

/**
 * Sampling settings per task, as frozen objects. A draft wants some variety and a
 * repetition penalty (small models loop); extraction (Module 03) wants the same answer
 * every time. Model families recommend different settings: check the model card, and
 * let the evals decide.
 */
export const SAMPLING_PRESETS = Object.freeze({
  draft: Object.freeze({ temperature: 0.7, topP: 0.9, maxNewTokens: 400, repetitionPenalty: 1.1 }),
  extract: Object.freeze({ temperature: 0, maxNewTokens: 256 }),
} satisfies Record<string, SamplingParams>);
