import type { Result } from "../result.ts";
import type { EngineInfo, GenerateRequest, GenerateResult, LoadProgress } from "./schemas.ts";

/**
 * A text-generation backend: the seam the whole course grows from. In this course it's
 * backed by a Web Worker running Transformers.js. Later the same interface can be backed
 * by HTTP (Ollama, vLLM, a hosted API), and the code that uses it doesn't change.
 *
 * Expected failures (WebGPU unavailable, out of memory, not loaded) come back as
 * `{ ok: false }` values. Only bugs throw.
 */
export interface TextEngine {
  /** "worker:onnx-community/Qwen3-0.6B-ONNX" */
  readonly id: string;
  readonly info: EngineInfo;
  /** Downloads (or reads from cache) and compiles the model. */
  readonly load: (
    onProgress?: (progress: LoadProgress) => void,
  ) => Promise<Result<{ readonly loadMs: number }>>;
  readonly generate: (request: GenerateRequest) => Promise<Result<GenerateResult>>;
  /** Frees the model's memory. Call it before switching models. */
  readonly dispose: () => Promise<void>;
}
