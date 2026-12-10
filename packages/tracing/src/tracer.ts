import type { AttrValue, Span, SpanContext, SpanKind } from "./span.ts";

/** Where finished spans go. A plain function: write them to a database, a list, a log. */
export type Sink = (spans: readonly Span[]) => Promise<void>;

/** A span that's still running. Its `traceId` and `spanId` are the parent for child spans. */
export interface ActiveSpan extends SpanContext {
  readonly set: (attrs: Readonly<Record<string, AttrValue>>) => void;
  readonly setInput: (input: unknown) => void;
  readonly setOutput: (output: unknown) => void;
  /** Marks an expected failure (a Result error) without throwing. */
  readonly fail: (message: string) => void;
}

export interface Tracer {
  /**
   * Runs `fn` inside a new span. With no `parent`, the span starts a new trace.
   * The parent is passed explicitly, never read from a global: async context doesn't
   * survive `await` everywhere, and it never crosses `postMessage`.
   */
  readonly span: <T>(
    name: string,
    kind: SpanKind,
    fn: (span: ActiveSpan) => Promise<T>,
    parent?: SpanContext,
  ) => Promise<T>;
  /** Adds a span that finished somewhere else, such as the worker. */
  readonly record: (span: Span) => void;
  /** Writes every buffered span. Resolves when the sinks are done. */
  readonly flush: () => Promise<void>;
}

/** A short random id. Good enough for spans, and needs no `crypto` (core has no DOM lib). */
const randomId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/**
 * Creates a tracer. Spans are buffered per trace and written in one batch when the
 * trace's last open span ends, so a generate with three child spans is one write.
 */
export const createTracer = (opts: {
  readonly sinks: readonly Sink[];
  readonly now?: () => number;
  readonly newId?: () => string;
  /** Tracing must never break the app: a failing sink is reported here. */
  readonly onSinkError?: (error: unknown) => void;
}): Tracer => {
  const now = opts.now ?? Date.now;
  const newId = opts.newId ?? randomId;
  let buffer: readonly Span[] = [];
  const open = new Map<string, number>();
  let writing: Promise<void> = Promise.resolve();

  const write = (traceId: string) => {
    const batch = buffer.filter((s) => s.traceId === traceId);
    if (!batch.length) return;
    buffer = buffer.filter((s) => s.traceId !== traceId);
    writing = writing
      .then(() => Promise.all(opts.sinks.map((sink) => sink(batch))))
      .then(
        () => {},
        (error) => opts.onSinkError?.(error),
      );
  };

  const finish = (span: Span) => {
    buffer = [...buffer, span];
    if ((open.get(span.traceId) ?? 0) === 0) write(span.traceId);
  };

  return {
    span: async (name, kind, fn, parent) => {
      const ctx = { traceId: parent?.traceId ?? newId(), spanId: newId() };
      open.set(ctx.traceId, (open.get(ctx.traceId) ?? 0) + 1);
      const startMs = now();
      let attrs: Record<string, AttrValue> = {};
      let input: unknown;
      let output: unknown;
      let error: Span["error"];

      const active: ActiveSpan = {
        ...ctx,
        set: (more) => void (attrs = { ...attrs, ...more }),
        setInput: (value) => void (input = value),
        setOutput: (value) => void (output = value),
        fail: (message) => void (error = { message }),
      };
      try {
        return await fn(active);
      } catch (thrown) {
        error =
          thrown instanceof Error
            ? { message: thrown.message, stack: thrown.stack }
            : { message: String(thrown) };
        throw thrown;
      } finally {
        open.set(ctx.traceId, (open.get(ctx.traceId) ?? 1) - 1);
        finish({
          ...ctx,
          ...(parent ? { parentId: parent.spanId } : {}),
          name,
          kind,
          startMs,
          endMs: now(),
          status: error ? "error" : "ok",
          attrs,
          ...(input === undefined ? {} : { input }),
          ...(output === undefined ? {} : { output }),
          ...(error ? { error } : {}),
        });
      }
    },
    record: finish,
    flush: async () => {
      for (const traceId of new Set(buffer.map((s) => s.traceId))) write(traceId);
      await writing;
    },
  };
};
