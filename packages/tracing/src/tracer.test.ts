import { describe, expect, it } from "vitest";
import nested from "../test/fixtures/trace-nested.json" with { type: "json" };
import { createMemorySink, createTracer, SpanSchema, sumUsage } from "./index.ts";

const setup = () => {
  const memory = createMemorySink();
  let id = 0;
  let clock = 0;
  const tracer = createTracer({
    sinks: [memory.sink],
    newId: () => `id${++id}`,
    now: () => (clock += 10),
  });
  return { tracer, memory };
};

describe("createTracer", () => {
  // Assessment 01.6
  it("nests spans with the right parentId, in one trace", async () => {
    const { tracer, memory } = setup();
    await tracer.span("outer", "app", (outer) =>
      tracer.span("inner", "llm", async () => "done", outer),
    );
    const spans = memory.spans();
    const outer = spans.find((s) => s.name === "outer");
    const inner = spans.find((s) => s.name === "inner");
    expect(outer?.parentId).toBeUndefined();
    expect(inner?.parentId).toBe(outer?.spanId);
    expect(inner?.traceId).toBe(outer?.traceId);
  });

  it("a thrown error closes the span with status error, and still throws", async () => {
    const { tracer, memory } = setup();
    await expect(
      tracer.span("boom", "app", async () => {
        throw new Error("no GPU");
      }),
    ).rejects.toThrow("no GPU");
    expect(memory.spans()[0]).toMatchObject({ status: "error", error: { message: "no GPU" } });
  });

  it("fail() marks an expected failure without throwing", async () => {
    const { tracer, memory } = setup();
    await tracer.span("load", "app", async (s) => s.fail("not loaded"));
    expect(memory.spans()[0]?.status).toBe("error");
  });

  it("writes a trace in one batch, when its last open span ends", async () => {
    const batches: number[] = [];
    const tracer = createTracer({ sinks: [async (b) => void batches.push(b.length)] });
    await tracer.span("root", "app", async (root) => {
      await tracer.span("a", "llm", async () => {}, root);
      await tracer.span("b", "llm", async () => {}, root);
      expect(batches).toEqual([]); // nothing written while the root is open
    });
    await tracer.flush();
    expect(batches).toEqual([3]);
  });

  it("records spans that finished elsewhere under their parent", async () => {
    const { tracer, memory } = setup();
    await tracer.span("generate", "llm", async (s) => {
      tracer.record({
        traceId: s.traceId,
        spanId: "w",
        parentId: s.spanId,
        name: "worker.generate",
        kind: "app",
        startMs: 1,
        endMs: 2,
        status: "ok",
        attrs: {},
      });
    });
    const worker = memory.spans().find((s) => s.name === "worker.generate");
    expect(worker?.parentId).toBe(memory.spans().find((s) => s.name === "generate")?.spanId);
  });

  it("reports a failing sink instead of throwing", async () => {
    const errors: unknown[] = [];
    const tracer = createTracer({
      sinks: [async () => Promise.reject(new Error("disk full"))],
      onSinkError: (e) => errors.push(e),
    });
    await tracer.span("x", "app", async () => {});
    await tracer.flush();
    expect(errors).toHaveLength(1);
  });
});

describe("sumUsage", () => {
  // Assessment 01.7b
  it("adds input, output, and reasoning tokens across nested llm spans, and skips the rest", () => {
    expect(sumUsage(SpanSchema.array().parse(nested))).toEqual({
      inputTokens: 45,
      outputTokens: 131,
      reasoningTokens: 12,
      totalTokens: 176,
    });
  });

  it("is zero for a trace with no llm spans", () => {
    expect(sumUsage([{ kind: "app", attrs: {} }]).totalTokens).toBe(0);
  });
});
