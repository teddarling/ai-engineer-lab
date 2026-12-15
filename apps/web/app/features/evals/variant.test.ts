import { describe, expect, it } from "vitest";
import { runVariant, thinksInRun, variantLabel } from "./variant.ts";

describe("run variants", () => {
  it("names the strategy, the temperature, and thinking", () => {
    expect(runVariant("v2", { temperature: 0.7, thinks: true })).toBe("v2@t0.7+think");
    expect(variantLabel("v2@t0.7+think")).toBe(
      "Prompt v2 (schema in the prompt) · t0.7 · thinking",
    );
  });

  it("never calls a constrained run thinking: the constraint blocks it", () => {
    const always = { thinking: "always" } as const;
    expect(thinksInRun(always, "constrained", false)).toBe(false);
    expect(thinksInRun({ thinking: "switch" }, "constrained", true)).toBe(false);
    expect(variantLabel("constrained+think")).toBe("Constrained (prompt v1)"); // stored before the fix
  });

  it("thinks when the model always does, or has a switch and it's on", () => {
    expect(thinksInRun({ thinking: "always" }, "v2", false)).toBe(true);
    expect(thinksInRun({ thinking: "switch" }, "v2", true)).toBe(true);
    expect(thinksInRun({ thinking: "switch" }, "v2", false)).toBe(false);
    expect(thinksInRun({}, "v2", true)).toBe(false);
  });
});
