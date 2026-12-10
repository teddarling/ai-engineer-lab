import type { GenerateResult } from "./schemas.ts";
import type { StreamEvent } from "./stream.ts";
import { finishThinking, initialThinkState, thinkStep, type ThinkState } from "./think.ts";

export type StreamStatus = "idle" | "loading" | "streaming" | "done" | "aborted" | "error";

/** A draft as it streams in. */
export interface StreamState {
  readonly status: StreamStatus;
  /** The answer so far. Thinking is kept apart, so it never ends up in the draft. */
  readonly text: string;
  readonly thinking: string;
  /** True while the model is inside its think block. */
  readonly isThinking: boolean;
  readonly split: ThinkState;
  /** The final result, with usage. An aborted run gets one too: the worker still counts. */
  readonly result?: GenerateResult;
  readonly error?: string;
}

export const initialStreamState: StreamState = {
  status: "idle",
  text: "",
  thinking: "",
  isThinking: false,
  split: initialThinkState,
};

/** Puts the think splitter's result into the state. */
const withSplit = (state: StreamState, split: ThinkState): StreamState => ({
  ...state,
  split,
  text: split.answer,
  thinking: split.thinking,
  isThinking: split.phase === "thinking",
});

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
      return running(state) ? state : { ...initialStreamState, status: "loading" };
    case "token":
      // Tokens that arrive after Stop (or after the end) are ignored. The rest go
      // through the think splitter, so thinking and answer stay apart.
      return running(state)
        ? withSplit({ ...state, status: "streaming" }, thinkStep(state.split, event.text))
        : state;
    case "abort":
      return running(state)
        ? withSplit({ ...state, status: "aborted" }, finishThinking(state.split))
        : state;
    case "done":
      if (running(state)) {
        return withSplit(
          { ...state, status: "done", result: event.result },
          finishThinking(state.split),
        );
      }
      // A stopped run still reports its usage. Keep the partial text and the aborted status.
      return state.status === "aborted" ? { ...state, result: event.result } : state;
    case "error":
      return running(state) ? { ...state, status: "error", error: event.message } : state;
  }
};
