import type { SpanContext } from "@workbench/tracing";
import type { Result } from "../result.ts";
import type { TextEngine } from "./text.ts";
import { speedOf, type Speed } from "./usage.ts";

/** One bench run. */
export interface BenchRun extends Speed {
  readonly ttftMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** Characters written. Token counts differ between tokenizers; characters don't. */
  readonly outputChars: number;
}

/** A bench: every run, and the median decode speed. */
export interface BenchReport {
  readonly runs: readonly BenchRun[];
  readonly medianTokensPerSec: number;
}

/** Long enough that a small model writes all 64 tokens. */
export const BENCH_PROMPT = "Write a short paragraph about a lighthouse keeper.";

const median = (values: readonly number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

/**
 * Measures any TextEngine: a fixed prompt, 64 new tokens, 3 runs, greedy decoding.
 * It reports the median, because the first run on WebGPU includes shader compilation
 * and a laptop on battery can throttle. Load the engine first.
 */
export const runBench = async (
  engine: TextEngine,
  opts: {
    readonly runs?: number;
    readonly maxNewTokens?: number;
    readonly traceContext?: SpanContext;
  } = {},
): Promise<Result<BenchReport>> => {
  const runs: BenchRun[] = [];
  for (let i = 0; i < (opts.runs ?? 3); i++) {
    const result = await engine.generate({
      messages: [{ role: "user", content: BENCH_PROMPT }],
      sampling: { maxNewTokens: opts.maxNewTokens ?? 64, temperature: 0 },
      traceContext: opts.traceContext,
    });
    if (!result.ok) return result;
    runs.push({
      ...speedOf(result.value),
      ttftMs: result.value.ttftMs,
      inputTokens: result.value.usage.inputTokens,
      outputTokens: result.value.usage.outputTokens,
      outputChars: result.value.text.length,
    });
  }
  return {
    ok: true,
    value: { runs, medianTokensPerSec: median(runs.map((r) => r.outputTokensPerSec)) },
  };
};

/** Time to first token over many runs: the spread matters as much as the middle. */
export interface TtftReport {
  readonly ttftMs: readonly number[];
  readonly min: number;
  readonly median: number;
  readonly max: number;
}

/** Stretch: measures only the first token, `runs` times (10 by default), with 1 new token each. */
export const runTtftBench = async (
  engine: TextEngine,
  opts: { readonly runs?: number; readonly traceContext?: SpanContext } = {},
): Promise<Result<TtftReport>> => {
  const ttftMs: number[] = [];
  for (let i = 0; i < (opts.runs ?? 10); i++) {
    const result = await engine.generate({
      messages: [{ role: "user", content: BENCH_PROMPT }],
      sampling: { maxNewTokens: 1, temperature: 0 },
      traceContext: opts.traceContext,
    });
    if (!result.ok) return result;
    ttftMs.push(result.value.ttftMs);
  }
  return {
    ok: true,
    value: { ttftMs, min: Math.min(...ttftMs), median: median(ttftMs), max: Math.max(...ttftMs) },
  };
};
