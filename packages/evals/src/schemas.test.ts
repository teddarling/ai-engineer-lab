import { describe, expect, it } from "vitest";
import golden from "../../../data/briefs.golden.json" with { type: "json" };
import { DatasetFileSchema } from "./schemas.ts";

describe("data/briefs.golden.json", () => {
  it("parses, with 15 briefs", () => {
    const parsed = DatasetFileSchema.parse(golden);
    expect(parsed.cases).toHaveLength(15);
  });
});
