import { describe, expect, it } from "vitest";
import { createWorkerClient, type WorkerLike } from "./client.ts";
import { handleMessage } from "./handler.ts";

/** A fake worker that runs the real handler on the same thread. */
const fakeWorker = (): WorkerLike => {
  const listeners: ((event: MessageEvent) => void)[] = [];
  return {
    postMessage: (message) =>
      queueMicrotask(() => {
        for (const event of handleMessage(message, { block: () => {} })) {
          for (const listener of listeners) listener({ data: event } as MessageEvent);
        }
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
});
