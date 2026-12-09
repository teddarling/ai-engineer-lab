import { describe, expect, it } from "vitest";
import {
  buildDraftMessages,
  DRAFT_SYSTEM_PROMPT,
  LONG_SYSTEM_PROMPT,
  PROMPT_VERSION,
} from "./prompts.ts";

// The messages, not the rendered text: rendering depends on the model's template.
describe("buildDraftMessages", () => {
  it("is a short system prompt plus the trimmed brief", () => {
    expect(buildDraftMessages("  Reel about budgeting.\n")).toEqual([
      { role: "system", content: DRAFT_SYSTEM_PROMPT },
      { role: "user", content: "Reel about budgeting." },
    ]);
  });

  it("never adds the generation prompt by hand (the template does that)", () => {
    const text = buildDraftMessages("x")
      .map((m) => m.content)
      .join("\n");
    expect(text).not.toMatch(/<\|im_start\|>|assistant:/i);
  });

  it("has a version, and the long prompt is the same task in many more words", () => {
    expect(PROMPT_VERSION).toMatch(/^draft-v\d+$/);
    expect(LONG_SYSTEM_PROMPT.length).toBeGreaterThan(DRAFT_SYSTEM_PROMPT.length * 5);
  });
});
