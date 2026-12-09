import { describe, expect, it } from "vitest";
import { courseMeta } from "./course-meta.ts";

describe("courseMeta", () => {
  it("links a panel to its module's lab", () => {
    expect(courseMeta("M03", "Plan cards")).toEqual({
      module: "M03",
      label: "Plan cards",
      href: "/labs/03-json",
    });
  });
  it("is frozen", () => {
    expect(Object.isFrozen(courseMeta("M00", "Environment"))).toBe(true);
  });
  it("rejects unknown module ids", () => {
    expect(() => courseMeta("M13", "Nope")).toThrow();
    expect(() => courseMeta("m00", "Nope")).toThrow();
  });
});
