import { describe, expect, it } from "vitest";
import qwen from "../../../../data/fixtures/json/qwen3-0.6b.json" with { type: "json" };
import { extractJson } from "./extract.ts";

// Assessment 03.1
describe("extractJson", () => {
  it("finds the object inside a code fence and after a preamble", () => {
    const fenced = '```json\n{"title": "Herbs"}\n```';
    const prose = 'Sure! Here\'s your JSON:\n\n{"title": "Herbs"}\n\nHope it helps!';
    expect(extractJson(fenced)).toEqual({ ok: true, value: '{"title": "Herbs"}' });
    expect(extractJson(prose)).toEqual({ ok: true, value: '{"title": "Herbs"}' });
  });

  it("isn't fooled by braces and escaped quotes inside strings", () => {
    const text = 'Here: {"hook": "Use {curly} braces and \\"quotes}\\"", "beats": [{"a": 1}]} done';
    const found = extractJson(text);
    expect(found.ok && JSON.parse(found.value)).toEqual({
      hook: 'Use {curly} braces and "quotes}"',
      beats: [{ a: 1 }],
    });
  });

  it("reports a cut-off object as unclosed, not as the last complete beat", () => {
    const cut = '```json\n{"title": "Shins", "beats": [{"text": "Warm up"}, {"text": "Str';
    expect(extractJson(cut)).toMatchObject({ ok: false, error: { code: "unclosed" } });
    expect(extractJson("Just prose.")).toMatchObject({ ok: false, error: { code: "no_object" } });
  });

  it("recovers parseable JSON from every fenced Qwen3-0.6B fixture", () => {
    const fenced = qwen.outputs.filter((o) => o.text.trimStart().startsWith("```"));
    expect(fenced.length).toBeGreaterThan(10);
    for (const o of fenced) {
      const found = extractJson(o.text);
      expect(found.ok, o.caseId).toBe(true);
      if (found.ok) expect(() => JSON.parse(found.value), o.caseId).not.toThrow();
    }
  });
});
