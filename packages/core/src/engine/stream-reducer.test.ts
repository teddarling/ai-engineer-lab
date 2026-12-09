import { describe, expect, it } from "vitest";
import type { GenerateResult } from "./schemas.ts";
import type { StreamEvent } from "./stream.ts";
import { initialStreamState, streamReducer, type StreamState } from "./stream-reducer.ts";

const result: GenerateResult = {
  text: "Hi there",
  finishReason: "stop",
  usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13 },
  ttftMs: 50,
  durationMs: 200,
};

const run = (events: readonly StreamEvent[], from: StreamState = initialStreamState) =>
  events.reduce(streamReducer, from);

describe("streamReducer", () => {
  it("goes idle → loading → streaming → done", () => {
    expect(run([{ type: "start" }]).status).toBe("loading");
    expect(run([{ type: "start" }, { type: "token", text: "Hi" }]).status).toBe("streaming");
    const done = run([
      { type: "start" },
      { type: "token", text: "Hi" },
      { type: "token", text: " there" },
      { type: "done", result },
    ]);
    expect(done).toMatchObject({ status: "done", text: "Hi there", result });
  });

  // Assessment 02.2
  it("abort keeps the partial text and ignores later tokens", () => {
    const state = run([
      { type: "start" },
      { type: "token", text: "Half a" },
      { type: "abort" },
      { type: "token", text: " sentence" },
    ]);
    expect(state).toMatchObject({ status: "aborted", text: "Half a" });
  });

  it("an aborted run still gets its usage from the final done", () => {
    const state = run([
      { type: "start" },
      { type: "token", text: "Half" },
      { type: "abort" },
      { type: "done", result },
    ]);
    expect(state.status).toBe("aborted");
    expect(state.text).toBe("Half");
    expect(state.result?.usage.outputTokens).toBe(3);
  });

  // Assessment 02.3
  it("an error mid-stream moves to error and keeps the partial text", () => {
    const state = run([
      { type: "start" },
      { type: "token", text: "Part" },
      { type: "error", message: "device lost" },
    ]);
    expect(state).toMatchObject({ status: "error", text: "Part", error: "device lost" });
  });

  it("ignores a second start while one is running", () => {
    const streaming = run([{ type: "start" }, { type: "token", text: "A" }]);
    expect(streamReducer(streaming, { type: "start" })).toBe(streaming);
  });

  it("starts fresh after a finished run", () => {
    const done = run([{ type: "start" }, { type: "token", text: "Old" }, { type: "done", result }]);
    expect(streamReducer(done, { type: "start" })).toMatchObject({ status: "loading", text: "" });
  });

  it("ignores tokens and done when idle", () => {
    expect(
      run([
        { type: "token", text: "x" },
        { type: "done", result },
      ]),
    ).toBe(initialStreamState);
  });
});

describe("thinking while streaming", () => {
  it("keeps thinking apart from the answer, chunk by chunk", () => {
    const thinking = run([{ type: "start" }, { type: "token", text: "<think>\nThree herbs" }]);
    expect(thinking).toMatchObject({ isThinking: true, text: "", thinking: "\nThree herbs" });
    const answered = run(
      [
        { type: "token", text: "?\n</think>\n\nBasil." },
        { type: "done", result },
      ],
      thinking,
    );
    expect(answered).toMatchObject({
      isThinking: false,
      text: "Basil.",
      thinking: "\nThree herbs?\n",
    });
  });
});

describe("a recorded stream", () => {
  // Assessment 02.4: a real Qwen3-0.6B stream, recorded from the worker, replays to the same text.
  it("replays through the reducer to the final text", async () => {
    const { GenerateChunkSchema } = await import("./stream.ts");
    const fixture = (
      await import("../../test/fixtures/streams/qwen3-balcony-herbs.json", {
        with: { type: "json" },
      })
    ).default;
    const chunks = GenerateChunkSchema.array().parse(fixture.chunks);
    const state = run([{ type: "start" }, ...chunks]);
    expect(state.status).toBe("done");
    expect(state.text.trim()).toBe(state.result?.text);
    // Fewer chunks than tokens: the worker batches about 16 ms of text per message.
    expect(chunks.length).toBeLessThan(state.result?.usage.outputTokens ?? 0);
  });
});
