import { describe, expect, it, vi } from "vitest";
import { handleMessage, type HandlerDeps } from "./handler.ts";
import type { WorkerEvent } from "./protocol.ts";

const deps: HandlerDeps = { block: () => {} };

/** Runs the handler and collects every event it emits. */
const run = async (raw: unknown, d: HandlerDeps = deps): Promise<readonly WorkerEvent[]> => {
  const events: WorkerEvent[] = [];
  await handleMessage(raw, d, (event) => events.push(event));
  return events;
};

describe("handleMessage", () => {
  it("answers a ping with a pong for the same request", async () => {
    expect(await run({ type: "ping", requestId: "r1" })).toEqual([
      { type: "pong", requestId: "r1" },
    ]);
  });

  it("returns an error event (not a throw) for an unknown type", async () => {
    const events = await run({ type: "pnig", requestId: "r2" });
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event?.type).toBe("error");
    if (event?.type !== "error") return;
    expect(event.requestId).toBe("r2");
    expect(event.error.issues[0]?.path).toEqual(["type"]);
  });

  it("handles messages that aren't even objects", async () => {
    expect((await run("hello"))[0]).toMatchObject({ type: "error", requestId: null });
  });

  it("blocks through its deps, so tests don't have to wait", async () => {
    const block = vi.fn();
    expect(await run({ type: "block", requestId: "r3", ms: 2000 }, { block })).toEqual([
      { type: "done", requestId: "r3" },
    ]);
    expect(block).toHaveBeenCalledWith(2000);
  });

  it("says so when a worker without a model runtime gets a load", async () => {
    const load = { type: "load", requestId: "r4", modelId: "m", device: "webgpu", dtype: "q4" };
    expect((await run(load))[0]).toMatchObject({ type: "error", error: { code: "unsupported" } });
  });

  it("passes a load to the runtime, which can emit progress before its reply", async () => {
    const text = {
      load: vi.fn(async (request, emit) => {
        emit({ type: "progress", requestId: request.requestId, file: "a", loaded: 1, total: 2 });
        emit({ type: "loaded", requestId: request.requestId, loadMs: 5 });
      }),
      generate: vi.fn(async () => {}),
      dispose: vi.fn(async () => {}),
      render: vi.fn(async () => {}),
      abort: vi.fn(async () => {}),
      loadedModels: vi.fn(async () => {}),
    } satisfies HandlerDeps["text"];
    const load = { type: "load", requestId: "r5", modelId: "m", device: "wasm", dtype: "q4" };
    expect((await run(load, { ...deps, text })).map((e) => e.type)).toEqual(["progress", "loaded"]);
  });
});
