import { describe, expect, it } from "vitest";
import chunks from "../../test/fixtures/think/chunks.json" with { type: "json" };
import {
  harmonyStep,
  initialHarmonyState,
  initialThinkState,
  promptOpensThinking,
  splitHarmony,
  streamPrefix,
  splitThinking,
  thinkStep,
} from "./think.ts";
import { countReasoning } from "./usage.ts";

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

// Assessment 04.6, on real Qwen3 4B Thinking replies (its template opens <think> in the prompt).
describe("splitThinking when the prompt opened the block", async () => {
  const closed = (
    await import("../../test/fixtures/think/qwen3-4b-thinking-closed.json", {
      with: { type: "json" },
    })
  ).default;
  const cut = (
    await import("../../test/fixtures/think/qwen3-4b-thinking-cut.json", { with: { type: "json" } })
  ).default;

  it("sees the prompt open the block", () => {
    expect(promptOpensThinking(`…<|im_start|>assistant\n${closed.promptEnd.slice(-8)}`)).toBe(true);
    expect(promptOpensThinking("<|im_start|>assistant\n")).toBe(false);
  });

  it("without `opened`, the whole reasoning lands in the answer (the bug)", () => {
    const wrong = splitThinking([closed.text]);
    expect(wrong.thinking).toBe("");
    expect(wrong.answer).toMatch(/^Okay, let's tackle this query/);
  });

  it("with `opened`, a finished block splits into thinking and a JSON answer", () => {
    const split = splitThinking([closed.text], { opened: true });
    expect(split.thinking).toMatch(/^Okay, let's tackle this query/);
    expect(split.answer.trim().startsWith("{")).toBe(true);
    expect(() => JSON.parse(split.answer.trim())).not.toThrow();
  });

  it("a block cut off by the budget is all thinking, with no answer", () => {
    const split = splitThinking([cut.text], { opened: true });
    expect(split.answer).toBe("");
    expect(split.thinking.length).toBeGreaterThan(1000);
  });

  it("streamed, the reasoning starts inside the block too", () => {
    // The stream's reader never sees the prompt, so the stream supplies the opening tag.
    const prefix = streamPrefix(`<|im_start|>assistant\n<think>\n`);
    const live = [prefix, ...closed.text.split(/(?<= )/)].reduce(thinkStep, initialThinkState);
    expect(live.thinking).toMatch(/^Okay, let's tackle this query/);
    expect(live.answer.trim().startsWith("{")).toBe(true);
    expect(streamPrefix("<|im_start|>assistant\n")).toBe("");
  });

  it("a constrained reply is all answer, even when the template opened the block", () => {
    // Found recording Lab 04's reference runs: Qwen3 4B Thinking + constrained was 0/15.
    const prompt = `<|im_start|>assistant\n<think>\n`;
    const opened = promptOpensThinking(prompt, { constrained: true });
    expect(splitThinking(['{"hook":"Hi"}'], { opened })).toMatchObject({
      thinking: "",
      answer: '{"hook":"Hi"}',
    });
    expect(streamPrefix(prompt, { constrained: true })).toBe("");
  });

  it("countReasoning counts up to </think> from the first token when opened", () => {
    const tags = { open: 151667, close: 151668 };
    expect(countReasoning(closed.ids, tags)).toBe(0); // the bug: no opening tag in the ids
    expect(countReasoning(closed.ids, tags, { opened: true })).toBe(3351);
    expect(countReasoning(cut.ids, tags, { opened: true })).toBe(2048);
  });
});

describe("splitHarmony (gpt-oss)", async () => {
  const fx = (
    await import("../../test/fixtures/think/gpt-oss-20b-harmony.json", { with: { type: "json" } })
  ).default;

  it("splits the analysis channel from the final answer", () => {
    const split = splitHarmony(fx.text);
    expect(split?.thinking).toMatch(/^We need to produce JSON matching the schema/);
    expect(split?.answer).toMatch(/^```json\n\{/);
    expect(split?.answer).not.toContain("<|");
  });

  it("is everything-thinking when cut off before the final channel, and null for other text", () => {
    const cut = fx.text.slice(0, fx.text.indexOf("<|channel|>final"));
    expect(splitHarmony(cut)).toMatchObject({ answer: "" });
    expect(splitHarmony("<think>hi</think>{}")).toBeNull();
  });

  // The streamer sends each special token as a chunk of its own, and text word by word.
  const stream = (text: string) => {
    let state = initialHarmonyState;
    const shown: string[] = [];
    for (const piece of text.split(/(<\|[^|]+\|>)|(?<= )/).filter(Boolean)) {
      const [next, out] = harmonyStep(state, piece);
      state = next;
      shown.push(out);
    }
    return shown;
  };

  it("streams the channels as a think block, so reasoning never shows as the answer", () => {
    const live = splitThinking(stream(fx.text));
    const whole = splitHarmony(fx.text)!;
    expect(live.thinking.trim()).toBe(whole.thinking);
    expect(live.answer.trim()).toBe(whole.answer);
  });

  it("streams a cut-off reply as all thinking, and constrained JSON untouched", () => {
    const cut = fx.text.slice(0, fx.text.indexOf("<|end|>"));
    expect(splitThinking(stream(cut)).answer).toBe("");
    const json = fx.constrained.text.replace("<|return|>", "");
    expect(stream(fx.constrained.text).join("")).toBe(json);
  });
});
