import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checkConstrainable } from "./schema-check.ts";

// Assessment 03.6
describe("checkConstrainable", () => {
  it("warns on pattern and format, with where they are", () => {
    const schema = z.toJSONSchema(
      z.object({
        duration: z.string().regex(/^\d:\d{2}$/),
        contact: z.email(),
        beats: z.array(z.object({ text: z.string().min(3) })),
      }),
    );
    const warnings = checkConstrainable(schema);
    // z.email() emits both a format and a pattern: two things the engine can't enforce.
    expect(warnings.map((w) => w.split(":")[0])).toEqual([
      "$.properties.duration.pattern",
      "$.properties.contact.format",
      "$.properties.contact.pattern",
    ]);
  });

  it("passes a plain schema, and a property *named* pattern", () => {
    expect(checkConstrainable(z.toJSONSchema(z.object({ title: z.string().max(80) })))).toEqual([]);
    const named = { type: "object", properties: { pattern: { type: "string" } } };
    expect(checkConstrainable(named)).toEqual([]);
  });
});
