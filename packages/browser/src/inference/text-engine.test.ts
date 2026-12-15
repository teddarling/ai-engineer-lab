import { REGISTRY, type ModelEntry } from "@workbench/core/models";
import { createMemorySink, createTracer } from "@workbench/tracing";
import { describe, expect, it } from "vitest";
import type { WorkerClient } from "../worker/client.ts";
import { WorkerEventSchema, type WorkerEvent } from "../worker/protocol.ts";
import { createWorkerTextEngine } from "./text-engine.ts";

/** A worker client that answers generate the way the real worker does: span event, then reply. */
const fakeClient = (fail = false): WorkerClient => ({
  request: async (body, onInterim) => {
    if (body.type !== "generate")
      return { ok: true, value: { type: "loaded", requestId: "r", loadMs: 5 } };
    if (fail) return { ok: false, error: { code: "generate_failed", message: "device lost" } };
    const parent = body.request.traceContext;
    // Parse it like the client does: worker events must pass Zod.
    const span: WorkerEvent = WorkerEventSchema.parse({
      type: "span",
      requestId: "r",
      span: {
        traceId: parent?.traceId,
        spanId: "w",
        parentId: parent?.spanId,
        name: "worker.generate",
        kind: "app",
        startMs: 1,
        endMs: 2,
        status: "ok",
        attrs: { "workbench.ttft_ms": 40 },
      },
    });
    onInterim?.(span);
    return {
      ok: true,
      value: {
        type: "generated",
        requestId: "r",
        result: {
          text: "Hello!",
          finishReason: "stop",
          usage: { inputTokens: 15, outputTokens: 10, totalTokens: 25 },
          ttftMs: 40,
          durationMs: 130,
        },
      },
    };
  },
  onEvent: () => () => {},
  postRaw: () => {},
  pending: () => ({}),
  close: () => {},
});

const setup = (fail = false) => {
  const memory = createMemorySink();
  const engine = createWorkerTextEngine({
    client: fakeClient(fail),
    model: REGISTRY[0] as ModelEntry,
    device: "webgpu",
    dtype: "q4f16",
    tracer: createTracer({ sinks: [memory.sink] }),
  });
  return { engine, memory };
};

const say = { messages: [{ role: "user" as const, content: "Say hello." }] };

describe("createWorkerTextEngine tracing", () => {
  it("every generate produces an llm span with token usage and speed", async () => {
    const { engine, memory } = setup();
    expect((await engine.generate(say)).ok).toBe(true);
    const span = memory.spans().find((s) => s.name === "generate");
    expect(span?.kind).toBe("llm");
    expect(span?.attrs).toMatchObject({
      "gen_ai.request.model": "onnx-community/Qwen3-0.6B-ONNX",
      "gen_ai.usage.input_tokens": 15,
      "gen_ai.usage.output_tokens": 10,
      "workbench.ttft_ms": 40,
      "workbench.output_tokens_per_sec": 100,
    });
  });

  // Assessment 01.7
  it("the worker's span lands under the caller's span", async () => {
    const { engine, memory } = setup();
    await engine.generate(say);
    const generate = memory.spans().find((s) => s.name === "generate");
    const worker = memory.spans().find((s) => s.name === "worker.generate");
    expect(worker?.parentId).toBe(generate?.spanId);
    expect(worker?.traceId).toBe(generate?.traceId);
  });

  it("a failed generate still produces a span, with status error", async () => {
    const { engine, memory } = setup(true);
    expect((await engine.generate(say)).ok).toBe(false);
    expect(memory.spans()[0]).toMatchObject({ name: "generate", status: "error" });
  });

  it("nests under a parent passed in the request", async () => {
    const { engine, memory } = setup();
    await engine.generate({ ...say, traceContext: { traceId: "bench-trace", spanId: "bench" } });
    expect(memory.spans().find((s) => s.name === "generate")).toMatchObject({
      traceId: "bench-trace",
      parentId: "bench",
    });
  });
});

describe("createWorkerTextEngine after dispose", () => {
  // A switch can dispose an engine before its caller gets to load it. That load must not
  // put the old model back in memory next to the new one.
  it("a disposed engine doesn't load again", async () => {
    const { engine } = setup();
    await engine.dispose();
    expect(await engine.load()).toMatchObject({ ok: false, error: { code: "disposed" } });
  });
});
