import { describe, expect, it } from "vitest";
import m4Max from "../../test/fixtures/profiles/m4-max.json" with { type: "json" };
import noF16 from "../../test/fixtures/profiles/no-f16.json" with { type: "json" };
import noWebgpu from "../../test/fixtures/profiles/no-webgpu.json" with { type: "json" };
import { chooseRuntime, DeviceFactsSchema, REGISTRY, type ModelEntry } from "./index.ts";

const facts = (json: unknown) => DeviceFactsSchema.parse(json);

// Assessment 01.5
describe("chooseRuntime", () => {
  it.each(REGISTRY)("never picks q4f16 without shader-f16 ($label)", (model) => {
    expect(chooseRuntime(facts(noF16), model).dtype).not.toBe("q4f16");
  });

  it("picks webgpu + q4f16 on a GPU with shader-f16", () => {
    expect(chooseRuntime(facts(m4Max), REGISTRY[0] as ModelEntry)).toEqual({
      device: "webgpu",
      dtype: "q4f16",
    });
  });

  it("returns wasm when Force WASM is on", () => {
    const choice = chooseRuntime({ ...facts(m4Max), forcedWasm: true }, REGISTRY[0] as ModelEntry);
    expect(choice).toEqual({ device: "wasm", dtype: "q4" });
  });

  it("returns wasm when there's no WebGPU", () => {
    expect(chooseRuntime(facts(noWebgpu), REGISTRY[0] as ModelEntry).device).toBe("wasm");
  });

  // The pack must run everywhere. Bigger models may ship only q4f16 (Qwen3 4B, gpt-oss);
  // without shader-f16 the picker (Module 04) marks them too big instead.
  it.each(REGISTRY.filter((m) => m.inPack))(
    "pack model $label ships q4, the weights every device can run",
    (model) => {
      expect(model.dtypes.q4).toBeGreaterThan(0);
    },
  );
});
