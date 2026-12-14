import type { EvalMetrics } from "./schemas.ts";

/** The part of an eval_results row these functions read. */
interface ResultRow {
  readonly caseId: string;
  readonly scorer: string;
  /** Which repeat (M04). Each repeat spent its own tokens. */
  readonly repeat?: number;
  readonly score: number;
  readonly metrics: unknown;
}

const tokensOf = (metrics: unknown): number => {
  const m = metrics as Partial<EvalMetrics> | null;
  return (m?.inputTokens ?? 0) + (m?.outputTokens ?? 0);
};

/** One entry per case and repeat: metrics are on every scorer's row, so count each run of a case once. */
const byCase = (results: readonly ResultRow[]) => [
  ...new Map(results.map((r) => [`${r.caseId}#${r.repeat ?? 0}`, r] as const)).values(),
];

/**
 * Total tokens ÷ cases that pass `scorer`: what one *good* result costs. A strategy that
 * passes more often but retries a lot can cost more per good result than one that passes
 * slightly less. Every case's tokens count, failed ones too. Null when nothing passed.
 */
export const tokensPerPass = (results: readonly ResultRow[], scorer: string): number | null => {
  const passed = results.filter((r) => r.scorer === scorer && r.score >= 1).length;
  if (passed === 0) return null;
  const total = byCase(results).reduce((sum, r) => sum + tokensOf(r.metrics), 0);
  return Math.round(total / passed);
};

/** The middle value (the lower one of the middle two). Medians, because one long brief skews sums. */
export const median = (values: readonly number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted.length ? (sorted[Math.floor((sorted.length - 1) / 2)] ?? 0) : 0;
};

/** One run in a few numbers, for one scorer: passed of total, median tokens, tokens per pass. */
export const summarizeRun = (results: readonly ResultRow[], scorer: string) => {
  const rows = results.filter((r) => r.scorer === scorer);
  return {
    passed: rows.filter((r) => r.score >= 1).length,
    total: rows.length,
    medianTokens: median(byCase(results).map((r) => tokensOf(r.metrics))),
    tokensPerPass: tokensPerPass(results, scorer),
  };
};
