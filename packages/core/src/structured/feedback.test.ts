import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatZodIssues } from "./feedback.ts";

// Assessment 03.5
describe("formatZodIssues", () => {
  it("writes one short line per issue, with its path", () => {
    const schema = z.object({
      hook: z.string(),
      beats: z.array(z.object({ seconds: z.number().int() })),
    });
    const parsed = schema.safeParse({ beats: [{ seconds: 5 }, { seconds: 2.5 }] });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const lines = formatZodIssues(parsed.error).split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^- hook: /);
    expect(lines[1]).toMatch(/^- beats\[1\]\.seconds: .*int/);
  });

  it("names the whole reply when the problem has no path", () => {
    const parsed = z.object({ a: z.string() }).safeParse("not an object");
    expect(!parsed.success && formatZodIssues(parsed.error)).toMatch(/^- \(the whole reply\): /);
  });
});
