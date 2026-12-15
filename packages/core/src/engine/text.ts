import type { Result } from "../result.ts";
import type { EngineInfo, GenerateRequest, GenerateResult, LoadProgress } from "./schemas.ts";
import type { GenerateChunk } from "./stream.ts";

/**
 * The part of an AbortSignal the engine uses. Core has no DOM types, so it says what it
 * needs; the browser's AbortSignal (and Node's) fits this shape.
 */
export interface AbortSignalLike {
  readonly aborted: boolean;
  readonly addEventListener: (
    type: "abort",
    listener: () => void,
    options?: { once?: boolean },
  ) => void;
  readonly removeEventListener: (type: "abort", listener: () => void) => void;
}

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
  /**
   * Streams text as the model writes it: `token` chunks, then one `done` (with usage)
   * or `error`. Aborting `signal` stops the generation itself, not just the reading.
   */
  readonly stream: (
    request: GenerateRequest,
    signal?: AbortSignalLike,
  ) => AsyncIterable<GenerateChunk>;
  /** Frees the model's memory, for good: create a new engine to load it again. Call it before switching models. */
  readonly dispose: () => Promise<void>;
}
