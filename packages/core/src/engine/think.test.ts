import { describe, expect, it } from "vitest";
import chunks from "../../test/fixtures/think/chunks.json" with { type: "json" };
import { initialThinkState, splitThinking, thinkStep } from "./think.ts";

// Assessment 02.5
describe("splitThinking", () => {
  it("handles a tag split across chunks", () => {
    const state = splitThinking(chunks.splitTag);
    expect(state.thinking.trim()).toBe("The user wants three herbs. Basil, mint, thyme.");
    expect(state.answer).toBe("**Hook:** Three herbs that love the sun.");
  });

  it("passes text with no think block straight to the answer", () => {
    expect(splitThinking(chunks.noThink)).toMatchObject({
      phase: "answer",
      thinking: "",
      answer: "**Hook:** Three herbs that love the sun.",
    });
  });

  it("keeps an unclosed (truncated) think block as thinking, with an empty answer", () => {
    const state = splitThinking(chunks.unclosed);
    expect(state.phase).toBe("thinking");
    expect(state.answer).toBe("");
    expect(state.thinking).toMatch(/Maybe basil\? Or$/);
  });

  it("an empty think block leaves only the answer", () => {
    expect(splitThinking(chunks.emptyBlock)).toMatchObject({ thinking: "\n\n", answer: "Hello!" });
  });

  it("holds back what might be a tag, and shows nothing too early", () => {
    expect(thinkStep(initialThinkState, "<th")).toMatchObject({
      phase: "start",
      answer: "",
      pending: "<th",
    });
  });

  it("a '<' that isn't a tag still reaches the answer", () => {
    expect(splitThinking(["Use < 5 pots"]).answer).toBe("Use < 5 pots");
    expect(splitThinking(["<"]).answer).toBe("<");
  });
});
