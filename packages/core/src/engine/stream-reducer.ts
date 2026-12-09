import type { GenerateResult } from "./schemas.ts";
import type { StreamEvent } from "./stream.ts";

export type StreamStatus = "idle" | "loading" | "streaming" | "done" | "aborted" | "error";

/** A draft as it streams in. */
export interface StreamState {
  readonly status: StreamStatus;
  readonly text: string;
  /** The final result, with usage. An aborted run gets one too: the worker still counts. */
  readonly result?: GenerateResult;
  readonly error?: string;
}

export const initialStreamState: StreamState = { status: "idle", text: "" };

const running = (s: StreamState) => s.status === "loading" || s.status === "streaming";

/**
 * Every state change of a streaming draft, as a pure function: the old state and an
 * event in, the new state out. It's tested without a model, and the same reducer
 * works for the AI SDK's stream in Module 07.
 *
 * idle → loading → streaming → done | aborted | error
 */
export const streamReducer = (state: StreamState, event: StreamEvent): StreamState => {
  switch (event.type) {
    case "start":
      // One generation at a time: a second start while one runs is ignored.
      return running(state) ? state : { status: "loading", text: "" };
    case "token":
      // Tokens that arrive after Stop (or after the end) are ignored.
      return running(state)
        ? { ...state, status: "streaming", text: state.text + event.text }
        : state;
    case "abort":
      return running(state) ? { ...state, status: "aborted" } : state;
    case "done":
      if (running(state)) return { ...state, status: "done", result: event.result };
      // A stopped run still reports its usage. Keep the partial text and the aborted status.
      return state.status === "aborted" ? { ...state, result: event.result } : state;
    case "error":
      return running(state) ? { ...state, status: "error", error: event.message } : state;
  }
};
