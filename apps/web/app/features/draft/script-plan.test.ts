import { classifyJsonFailure, extractJson, repairJson } from "@workbench/core/structured";
import { FixtureFileSchema } from "@workbench/evals";
import { describe, expect, it } from "vitest";
import { ScriptPlanSchema } from "./script-plan";

const files = import.meta.glob("../../../../../data/fixtures/json/*.json", {
  eager: true,
  import: "default",
});
const outputs = Object.values(files).flatMap((raw) => {
  const file = FixtureFileSchema.parse(raw);
  return file.outputs.map((o) => ({ ...o, source: file.name }));
});
const isPlan = (value: unknown) => ScriptPlanSchema.safeParse(value).success;
const parses = (text: string) => {
  try {
    return { ok: true as const, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false as const };
  }
};

describe("prompt v1 fixtures through extract → repair → ScriptPlanSchema", () => {
  it("recovers none: the shape is wrong, not just the syntax", () => {
    const recovered = outputs.filter((o) => {
      const found = extractJson(o.text);
      const json = found.ok ? found.value : o.text.slice(Math.max(o.text.indexOf("{"), 0));
      const parsed = parses(repairJson(json).text);
      return parsed.ok && isPlan(parsed.value);
    });
    expect(outputs).toHaveLength(60);
    expect(recovered).toHaveLength(0);
  });

  it("repair fixes the trailing comma, and the schema still says beats are the wrong shape", () => {
    const llama = outputs.find((o) => o.source.startsWith("llama-1b") && o.caseId === "B14");
    const found = llama && extractJson(llama.text);
    expect(found?.ok).toBe(true);
    if (!found?.ok) return;
    expect(parses(found.value).ok).toBe(false);
    const fixed = parses(repairJson(found.value).text);
    expect(fixed.ok).toBe(true);
    const plan = ScriptPlanSchema.safeParse(fixed.ok ? fixed.value : null);
    expect(plan.success).toBe(false);
    expect(plan.error?.issues.some((i) => i.path[0] === "beats")).toBe(true);
  });

  it("the schema turns Granite's 'parsed' replies into wrong_shape (beats as plain strings)", () => {
    const granite = outputs.filter((o) => o.source.startsWith("granite-1b"));
    const labels = granite.map((o) => classifyJsonFailure(o.text, isPlan));
    expect(labels.filter((l) => l === "ok")).toHaveLength(0);
    expect(labels.filter((l) => l === "wrong_shape")).toHaveLength(10);
  });
});
