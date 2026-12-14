import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  beatCount,
  durationWithin,
  hasCta,
  noEmptyBeats,
  parses,
  schemaValid,
  secondsInBrief,
} from "./scorers.ts";

const good = {
  title: "Balcony herbs",
  hook: "Three herbs that love a tiny balcony.",
  beats: [
    { text: "Basil wants six hours of sun.", seconds: 20 },
    { text: "Thyme forgives a missed watering.", seconds: 20 },
    { text: "Mint goes in its own pot.", seconds: 15 },
  ],
  cta: "Follow for week two.",
};
const brief = "60-second video for first-time balcony gardeners.";
const input = (json: unknown) => ({ brief, text: JSON.stringify(json), json });
const Plan = z.object({ title: z.string(), beats: z.array(z.object({ seconds: z.int() })) });

// Assessment 03.7
describe("scorers on hand-made plans", () => {
  it("pass a good plan", () => {
    for (const scorer of [
      parses,
      schemaValid(Plan),
      beatCount({ min: 2, max: 8 }),
      durationWithin({ tolerance: 0.25 }),
      hasCta,
    ]) {
      expect(scorer(input(good)), scorer(input(good)).name).toMatchObject({ score: 1 });
    }
  });

  it("fail what each one is about, with a reason", () => {
    expect(parses({ brief, text: "Sure! Here", json: undefined })).toMatchObject({
      score: 0,
      note: "no JSON that parses",
    });
    expect(schemaValid(Plan)(input({ ...good, beats: ["a", "b"] })).note).toMatch(/^2 issue/);
    expect(beatCount({ min: 2, max: 8 })(input({ ...good, beats: [good.beats[0]] })).note).toBe(
      "1 beats, want 2–8",
    );
    expect(
      durationWithin({ tolerance: 0.25 })(input({ ...good, beats: [{ text: "x", seconds: 120 }] }))
        .note,
    ).toBe("120s, want 60s ±25%");
    expect(hasCta(input({ ...good, cta: " " }))).toMatchObject({
      score: 0,
      note: "no call to action",
    });
  });

  it("read the target length from the brief", () => {
    expect(secondsInBrief("30-second reel: one shortcut")).toBe(30);
    expect(secondsInBrief("A 45 second video for runners")).toBe(45);
    expect(secondsInBrief("Short video for cat owners")).toBe(60);
  });
});

describe("noEmptyBeats (stretch)", () => {
  it("fails a plan with a blank beat, and beats as plain strings", () => {
    expect(noEmptyBeats(input(good))).toMatchObject({ score: 1 });
    const blank = { ...good, beats: [...good.beats, { text: "  ", seconds: 5 }] };
    expect(noEmptyBeats(input(blank))).toMatchObject({ score: 0, note: "1 empty beat(s)" });
    // The most common real failure (Granite, Qwen prompt v1): beats as strings, no text field.
    expect(noEmptyBeats(input({ ...good, beats: ["Basil", "Thyme"] }))).toMatchObject({ score: 0 });
  });
});
