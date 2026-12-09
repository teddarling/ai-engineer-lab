import type { WorkerRequest } from "./protocol.ts";

/** A request that has been sent and hasn't had its reply yet. */
export interface PendingEntry {
  readonly type: WorkerRequest["type"];
  readonly sentAt: number;
}

/** Pending requests by request id. */
export type PendingState = Readonly<Record<string, PendingEntry>>;

/** What happened to a request: it was sent, or its reply arrived. */
export type PendingAction =
  | {
      readonly type: "sent";
      readonly requestId: string;
      readonly request: WorkerRequest["type"];
      readonly at: number;
    }
  | { readonly type: "settled"; readonly requestId: string };

/**
 * Tracks which requests are waiting for a reply. A pure reducer: the old state and an
 * action in, a new state out, nothing changed in place. The course uses this
 * pattern for streaming, the agent loop, approvals, and checkpoints.
 */
export const pendingReducer = (state: PendingState, action: PendingAction): PendingState => {
  switch (action.type) {
    case "sent":
      return { ...state, [action.requestId]: { type: action.request, sentAt: action.at } };
    case "settled": {
      // A reply for a request we don't know about (or already settled) changes nothing.
      if (!(action.requestId in state)) return state;
      const { [action.requestId]: _settled, ...rest } = state;
      return rest;
    }
  }
};
