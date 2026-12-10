import type { Span } from "./span.ts";
import type { Sink } from "./tracer.ts";

/** Keeps spans in a list. For tests. */
export const createMemorySink = (): {
  readonly sink: Sink;
  readonly spans: () => readonly Span[];
} => {
  let spans: readonly Span[] = [];
  return {
    sink: async (batch) => void (spans = [...spans, ...batch]),
    spans: () => spans,
  };
};

/** Writes one line per span, for development. Pass `console.info` as `log`. */
export const createConsoleSink =
  (log: (line: string) => void): Sink =>
  async (batch) => {
    for (const s of batch) {
      log(
        `[trace ${s.traceId}] ${s.name} (${s.kind}) ${Math.round((s.endMs ?? s.startMs) - s.startMs)} ms ${s.status}`,
      );
    }
  };
