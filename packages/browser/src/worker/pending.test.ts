import { describe, expect, it } from "vitest";
import { pendingReducer, type PendingState } from "./pending.ts";

describe("pendingReducer", () => {
  it("sent, then settled, removes the entry", () => {
    const sent = pendingReducer({}, { type: "sent", requestId: "r1", request: "ping", at: 10 });
    expect(sent).toEqual({ r1: { type: "ping", sentAt: 10 } });
    expect(pendingReducer(sent, { type: "settled", requestId: "r1" })).toEqual({});
  });

  it("ignores a reply for an unknown id", () => {
    const state: PendingState = { r1: { type: "ping", sentAt: 10 } };
    expect(pendingReducer(state, { type: "settled", requestId: "nope" })).toBe(state);
  });

  it("never changes the old state", () => {
    const state: PendingState = Object.freeze({ r1: Object.freeze({ type: "ping", sentAt: 10 }) });
    pendingReducer(state, { type: "sent", requestId: "r2", request: "block", at: 20 });
    pendingReducer(state, { type: "settled", requestId: "r1" });
    expect(state).toEqual({ r1: { type: "ping", sentAt: 10 } });
  });
});
