import { describe, expect, it } from "vitest";
import granite from "../../../../data/fixtures/json/granite-1b.json" with { type: "json" };
import llama from "../../../../data/fixtures/json/llama-1b.json" with { type: "json" };
import qwenThinking from "../../../../data/fixtures/json/qwen3-0.6b-thinking.json" with { type: "json" };
import qwen from "../../../../data/fixtures/json/qwen3-0.6b.json" with { type: "json" };
import { classifyJsonFailure, hasKeys, type JsonFailure } from "./classify.ts";

const fourKeys = hasKeys(["title", "hook", "beats", "cta"]);

/** Labels checked by hand against each recorded output, B01 to B15 (2026-12-14, prompt v1). */
const EXPECTED: Record<string, string> = {
  "qwen3-0.6b":
    "fenced prose_wrapped fenced fenced fenced fenced fenced fenced fenced not_json fenced fenced fenced fenced fenced",
  "granite-1b":
    "ok ok ok truncated ok ok ok truncated fenced ok ok ok truncated truncated truncated",
  "llama-1b":
    "truncated not_json prose_wrapped truncated not_json truncated prose_wrapped prose_wrapped prose_wrapped not_json prose_wrapped truncated truncated trailing_comma prose_wrapped",
  "qwen3-0.6b-thinking": Array(15).fill("think_leak").join(" "),
};

// Assessment 03.2
describe("classifyJsonFailure on recorded fixtures", () => {
  for (const file of [qwen, granite, llama, qwenThinking]) {
    const name = file.name.split(" · ")[0] ?? file.name;
    it(`labels every ${name} output`, () => {
      const labels: readonly JsonFailure[] = file.outputs.map((o) =>
        classifyJsonFailure(o.text, fourKeys),
      );
      expect(labels.join(" ")).toBe(EXPECTED[name]);
    });
  }
});

describe("classifyJsonFailure", () => {
  it("calls clean JSON with the wrong keys wrong_shape", () => {
    expect(classifyJsonFailure('{"Title": "x", "hook": "y"}', fourKeys)).toBe("wrong_shape");
    expect(classifyJsonFailure('{"title":"t","hook":"h","beats":[],"cta":"c"}', fourKeys)).toBe(
      "ok",
    );
  });

  it("separates a trailing comma from other broken JSON", () => {
    expect(classifyJsonFailure('{"title": "t", "beats": ["a",],}', () => true)).toBe(
      "trailing_comma",
    );
    expect(classifyJsonFailure('{"title": "t" "hook": "h"}', () => true)).toBe("not_json");
  });
});
