import type { CapabilityProfile, Device } from "./profile.ts";
import type { Dtype, ModelEntry } from "./registry.ts";

/** Where and how to run one model on this device. */
export interface RuntimeChoice {
  readonly device: Device;
  readonly dtype: Dtype;
}

/**
 * Picks the device and weights for a model. WebGPU unless it's missing or Force WASM
 * is on. q4f16 only when the GPU has shader-f16: without it, q4f16 fails to load or
 * writes garbage. Otherwise q4, which every model in the pack ships (a test checks it).
 * Some bigger models ship only q4f16; Module 04's picker keeps them off devices without f16.
 * That's why the registry uses Qwen3-0.6B-ONNX and not the smaller Qwen3-0.6B-DQ-ONNX:
 * the DQ export only ships q4f16.
 */
export const chooseRuntime = (
  profile: Pick<CapabilityProfile, "webgpu" | "forcedWasm">,
  model: ModelEntry,
): RuntimeChoice => {
  const device: Device = profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm";
  const f16 = device === "webgpu" && profile.webgpu.shaderF16;
  const dtype: Dtype = f16 && model.dtypes.q4f16 !== undefined ? "q4f16" : "q4";
  return { device, dtype };
};
