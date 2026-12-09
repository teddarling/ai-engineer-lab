import { describe, expect, it } from "vitest";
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
