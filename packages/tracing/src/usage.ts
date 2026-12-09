import { ATTR } from "./span.ts";

/** Token totals for a trace (or any group of spans). */
export interface TraceUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly reasoningTokens: number;
  readonly totalTokens: number;
}

const numberAttr = (attrs: unknown, name: string): number => {
  const value =
    typeof attrs === "object" && attrs !== null ? (attrs as Record<string, unknown>)[name] : 0;
  return typeof value === "number" ? value : 0;
};

/**
 * Adds up the token usage of the llm spans in a trace. A pure fold: other span kinds
 * (load, worker, bench) carry no tokens of their own, so they're skipped. Works on
 * spans fresh from the tracer and on rows read back from the database.
 */
export const sumUsage = (
  spans: readonly { readonly kind: string; readonly attrs: unknown }[],
): TraceUsage =>
  spans
    .filter((s) => s.kind === "llm")
    .reduce<TraceUsage>(
      (sum, s) => ({
        inputTokens: sum.inputTokens + numberAttr(s.attrs, ATTR.inputTokens),
        outputTokens: sum.outputTokens + numberAttr(s.attrs, ATTR.outputTokens),
        reasoningTokens: sum.reasoningTokens + numberAttr(s.attrs, ATTR.reasoningTokens),
        totalTokens: sum.totalTokens + numberAttr(s.attrs, ATTR.totalTokens),
      }),
      { inputTokens: 0, outputTokens: 0, reasoningTokens: 0, totalTokens: 0 },
    );
