import { describe, expect, it, vi } from "vitest";
import { handleMessage } from "./handler.ts";

const deps = { block: () => {} };

describe("handleMessage", () => {
  it("answers a ping with a pong for the same request", () => {
    expect(handleMessage({ type: "ping", requestId: "r1" }, deps)).toEqual([
      { type: "pong", requestId: "r1" },
    ]);
  });

  it("returns an error event (not a throw) for an unknown type", () => {
    const events = handleMessage({ type: "pnig", requestId: "r2" }, deps);
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event?.type).toBe("error");
    if (event?.type !== "error") return;
    expect(event.requestId).toBe("r2");
    expect(event.error.issues[0]?.path).toEqual(["type"]);
  });

  it("echoes text back (stretch task)", () => {
    expect(handleMessage({ type: "echo", requestId: "r4", text: "hi" }, deps)).toEqual([
      { type: "echo", requestId: "r4", text: "hi" },
    ]);
  });

  it("handles messages that aren't even objects", () => {
    expect(handleMessage("hello", deps)[0]).toMatchObject({ type: "error", requestId: null });
  });

  it("blocks through its deps, so tests don't have to wait", () => {
    const block = vi.fn();
    expect(handleMessage({ type: "block", requestId: "r3", ms: 2000 }, { block })).toEqual([
      { type: "done", requestId: "r3" },
    ]);
    expect(block).toHaveBeenCalledWith(2000);
  });
});
