import { describe, expect, it } from "vitest";
import { repairJson } from "./repair.ts";

// Assessment 03.3
describe("repairJson", () => {
  it("drops trailing commas, outside strings only", () => {
    const fixed = repairJson('{"beats": ["a", "b",], "cta": "Go, now,",}');
    expect(JSON.parse(fixed.text)).toEqual({ beats: ["a", "b"], cta: "Go, now," });
    expect(fixed.fixes).toEqual(["trailing_commas"]);
  });

  it("turns curly quotes used as JSON quotes into straight ones, and keeps them as content", () => {
    const fixed = repairJson('{“title”: “Herbs”, "hook": "Say “hi” first"}');
    expect(JSON.parse(fixed.text)).toEqual({ title: "Herbs", hook: "Say “hi” first" });
    expect(fixed.fixes).toEqual(["smart_quotes"]);
  });

  it("closes the outer object after a complete value", () => {
    const fixed = repairJson('{"title": "Herbs", "beats": [{"text": "Basil", "seconds": 10}]');
    expect(JSON.parse(fixed.text)).toMatchObject({ title: "Herbs" });
    expect(fixed.fixes).toEqual(["closing_brace"]);
  });

  it("never invents content: a cut-off string or a missing key stays broken", () => {
    const cut = '{"title": "Herbs", "hook": "Three herbs that';
    expect(repairJson(cut)).toEqual({ text: cut, fixes: [] });
    const missing = repairJson('{"title": "Herbs", "hook": "Grow these"}');
    expect(Object.keys(JSON.parse(missing.text))).toEqual(["title", "hook"]); // no cta added
    const openArray = '{"beats": [{"text": "Basil", "seconds": 10}';
    expect(repairJson(openArray).fixes).toEqual([]); // only the final brace, never a ]
  });

  it("leaves valid JSON alone", () => {
    expect(repairJson('{"a": [1, 2], "b": "x"}')).toEqual({
      text: '{"a": [1, 2], "b": "x"}',
      fixes: [],
    });
  });
});
