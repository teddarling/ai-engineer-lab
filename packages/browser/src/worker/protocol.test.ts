import { describe, expect, it } from "vitest";
import { handleMessage } from "./handler.ts";
import { WorkerEventSchema, WorkerRequestSchema } from "./protocol.ts";

describe("WorkerRequestSchema", () => {
  it("accepts a ping with a request id", () => {
    expect(WorkerRequestSchema.safeParse({ type: "ping", requestId: "r1" }).success).toBe(true);
  });
  it("rejects a ping without a request id", () => {
    expect(WorkerRequestSchema.safeParse({ type: "ping" }).success).toBe(false);
  });
  it("rejects an unknown type", () => {
    expect(WorkerRequestSchema.safeParse({ type: "pnig", requestId: "r1" }).success).toBe(false);
  });
  it("caps how long the worker can be blocked", () => {
    expect(
      WorkerRequestSchema.safeParse({ type: "block", requestId: "r1", ms: 60_000 }).success,
    ).toBe(false);
  });
});

describe("WorkerEventSchema", () => {
  it("accepts an error event with no request id", () => {
    const event = {
      type: "error",
      requestId: null,
      error: { code: "invalid_request", message: "bad", issues: [] },
    };
    expect(WorkerEventSchema.safeParse(event).success).toBe(true);
  });
});

describe("speech messages", () => {
  // Assessment 02.10
  it("a transcribe request with Float32Array audio parses", () => {
    const request = {
      type: "transcribe",
      requestId: "s1",
      modelId: "onnx-community/whisper-base",
      device: "webgpu",
      dtype: "q4",
      audio: new Float32Array(16_000),
    };
    expect(WorkerRequestSchema.safeParse(request).success).toBe(true);
  });

  it("a malformed transcribe request (audio as a plain array) returns an error event", async () => {
    const events: unknown[] = [];
    const bad = {
      type: "transcribe",
      requestId: "s2",
      modelId: "m",
      device: "wasm",
      dtype: "q8",
      audio: [0, 0.1],
    };
    await handleMessage(bad, { block: () => {} }, (e) => events.push(e));
    expect(events[0]).toMatchObject({
      type: "error",
      requestId: "s2",
      error: { code: "invalid_request" },
    });
  });

  it("a worker without a speech runtime says so", async () => {
    const events: unknown[] = [];
    const ok = {
      type: "transcribe",
      requestId: "s3",
      modelId: "m",
      device: "wasm",
      dtype: "q8",
      audio: new Float32Array(4),
    };
    await handleMessage(ok, { block: () => {} }, (e) => events.push(e));
    expect(events[0]).toMatchObject({ type: "error", error: { code: "unsupported" } });
  });
});

describe("constrained generate requests", () => {
  const base = {
    type: "generate",
    requestId: "g1",
    modelId: "onnx-community/Qwen3-0.6B-ONNX",
    device: "webgpu",
    dtype: "q4f16",
    stream: false,
  };
  const messages = [{ role: "user", content: "Plan it." }];
  it("carries a JSON Schema constraint as plain JSON", () => {
    const schema = { type: "object", properties: { title: { type: "string" } } };
    const parsed = WorkerRequestSchema.safeParse({
      ...base,
      request: { messages, constraint: { type: "json_schema", schema } },
    });
    expect(parsed.success).toBe(true);
  });
  it("rejects a constraint type the engine doesn't know", () => {
    const parsed = WorkerRequestSchema.safeParse({
      ...base,
      request: { messages, constraint: { type: "grammar", gbnf: "root ::= x" } },
    });
    expect(parsed.success).toBe(false);
  });
});

describe("loaded-models", () => {
  it("the request and its reply parse", () => {
    expect(WorkerRequestSchema.safeParse({ type: "loaded-models", requestId: "m1" }).success).toBe(
      true,
    );
    const reply = {
      type: "loaded-models",
      requestId: "m1",
      models: [{ modelId: "onnx-community/Qwen3-0.6B-ONNX", device: "webgpu", dtype: "q4f16" }],
    };
    expect(WorkerEventSchema.safeParse(reply).success).toBe(true);
  });
});
