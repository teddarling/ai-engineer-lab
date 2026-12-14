import { describe, expect, it } from "vitest";
import { createWorkerClient, type WorkerLike } from "./client.ts";
import { handleMessage, type TextRuntime } from "./handler.ts";

/** A model runtime that "downloads" in two steps. */
const fakeText: TextRuntime = {
  load: async (request, emit) => {
    emit({ type: "progress", requestId: request.requestId, file: "w", loaded: 5, total: 10 });
    emit({ type: "progress", requestId: request.requestId, file: "w", loaded: 10, total: 10 });
    emit({ type: "loaded", requestId: request.requestId, loadMs: 12 });
  },
  generate: async () => {},
  dispose: async (request, emit) => emit({ type: "done", requestId: request.requestId }),
  render: async () => {},
  abort: async (request, emit) => emit({ type: "done", requestId: request.requestId }),
  loadedModels: async (request, emit) =>
    emit({ type: "loaded-models", requestId: request.requestId, models: [] }),
};

/** A fake worker that runs the real handler on the same thread. */
const fakeWorker = (): WorkerLike => {
  const listeners: ((event: MessageEvent) => void)[] = [];
  return {
    postMessage: (message) =>
      queueMicrotask(() => {
        void handleMessage(message, { block: () => {}, text: fakeText }, (event) => {
          for (const listener of listeners) listener({ data: event } as MessageEvent);
        });
      }),
    addEventListener: (_type, listener) => listeners.push(listener),
    terminate: () => {},
  };
};

describe("createWorkerClient", () => {
  it("matches a reply to its request", async () => {
    const client = createWorkerClient(fakeWorker());
    const reply = await client.request({ type: "ping" });
    expect(reply.ok && reply.value.type).toBe("pong");
    expect(client.pending()).toEqual({});
  });

  it("refuses to send an invalid request", async () => {
    const client = createWorkerClient(fakeWorker());
    const reply = await client.request({ type: "block", ms: -1 });
    expect(reply.ok).toBe(false);
  });

  it("tells listeners about error events for raw messages", async () => {
    const client = createWorkerClient(fakeWorker());
    const seen = new Promise((resolve) => client.onEvent(resolve));
    client.postRaw({ type: "pnig" });
    expect(await seen).toMatchObject({ type: "error", requestId: null });
  });

  it("resolves with the reply, and passes progress to onInterim", async () => {
    const client = createWorkerClient(fakeWorker());
    const seen: number[] = [];
    const reply = await client.request(
      { type: "load", modelId: "m", device: "webgpu", dtype: "q4f16" },
      (event) => event.type === "progress" && seen.push(event.loaded),
    );
    expect(reply.ok && reply.value.type).toBe("loaded");
    expect(seen).toEqual([5, 10]);
  });
});
