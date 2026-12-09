import {
  AutoModelForCausalLM,
  AutoTokenizer,
  env,
  TextStreamer,
  type Tensor,
  type PreTrainedModel,
  type PreTrainedTokenizer,
  type ProgressInfo,
} from "@huggingface/transformers";
import { countUsage } from "@workbench/core/engine";
import type { TextRuntime } from "../worker/handler.ts";
import {
  workerError,
  type DisposeRequest,
  type Emit,
  type GenerateMessage,
  type LoadRequest,
  type RuntimeKey,
} from "../worker/protocol.ts";

/**
 * Points ONNX Runtime at the WASM files the app serves itself, at /ort/.
 * By default Transformers.js fetches them from a CDN, so the app would break offline.
 * Call it once in the worker, before the first model loads.
 */
export const useLocalOnnxRuntime = (): void => {
  const wasm = env.backends.onnx.wasm;
  if (!wasm) return;
  wasm.wasmPaths = {
    mjs: "/ort/ort-wasm-simd-threaded.asyncify.mjs",
    wasm: "/ort/ort-wasm-simd-threaded.asyncify.wasm",
  };
};

/**
 * Renders chat messages with the model's own chat template, as text. Extra keys such
 * as `enable_thinking` (Qwen3) become template variables; Transformers.js passes them
 * through, but its types don't list them, hence the `object` spread.
 */
const renderChat = (
  tokenizer: PreTrainedTokenizer,
  messages: readonly { role: string; content: string }[],
  vars: { readonly thinking: boolean },
): string =>
  tokenizer.apply_chat_template([...messages], {
    tokenize: false,
    add_generation_prompt: true,
    ...({ enable_thinking: vars.thinking } as object),
  });

/** Lesson 02-01 renders templates. Until then, render says so. */
const renderNotYet: TextRuntime["render"] = async (request, emit) =>
  emit(workerError(request.requestId, "unsupported", "Not built yet: see lesson 02-01."));

/** A loaded model and its tokenizer. */
export interface LoadedModel {
  readonly tokenizer: PreTrainedTokenizer;
  readonly model: PreTrainedModel;
}

const keyOf = (k: RuntimeKey) => `${k.modelId}|${k.device}|${k.dtype}`;

/** Turns a load failure into words. A blocked Hub shows up as a failed fetch. */
const loadFailure = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return /fetch|network/i.test(message)
    ? `Couldn't download from huggingface.co (${message}). A proxy or firewall may be blocking it.`
    : message;
};

/**
 * The worker's model runtime, backed by Transformers.js. Loaded models are kept by
 * model × device × dtype, so a second load of the same model is instant.
 */
export const createTextRuntime = (): TextRuntime => {
  const loaded = new Map<string, Promise<LoadedModel>>();

  const load = async (request: LoadRequest, emit: Emit) => {
    const start = performance.now();
    // A model is several files (weights, tokenizer, config). Add up the bytes of every
    // file, and use the registry's size as the total, so the bar never jumps backwards
    // when the next file starts.
    const files = new Map<string, { loaded: number; total: number }>();
    let lastEmit = 0;
    const onProgress = (info: ProgressInfo) => {
      if (info.status !== "progress") return;
      files.set(info.file, { loaded: info.loaded, total: info.total });
      const now = performance.now();
      if (now - lastEmit < 100 && info.loaded < info.total) return; // about 10 updates a second
      lastEmit = now;
      const sum = [...files.values()].reduce(
        (acc, f) => ({ loaded: acc.loaded + f.loaded, total: acc.total + f.total }),
        { loaded: 0, total: 0 },
      );
      emit({
        type: "progress",
        requestId: request.requestId,
        file: info.file,
        loaded: sum.loaded,
        total: Math.max(sum.total, request.expectedBytes ?? 0),
      });
    };

    const key = keyOf(request);
    const pending =
      loaded.get(key) ??
      Promise.all([
        AutoTokenizer.from_pretrained(request.modelId, { progress_callback: onProgress }),
        AutoModelForCausalLM.from_pretrained(request.modelId, {
          device: request.device,
          dtype: request.dtype,
          progress_callback: onProgress,
        }),
      ]).then(([tokenizer, model]) => ({ tokenizer, model }));
    loaded.set(key, pending);

    try {
      await pending;
      emit({ type: "loaded", requestId: request.requestId, loadMs: performance.now() - start });
    } catch (error) {
      loaded.delete(key); // so the next try starts over
      emit(workerError(request.requestId, "load_failed", loadFailure(error)));
    }
  };

  const generate = async (message: GenerateMessage, emit: Emit) => {
    const entry = loaded.get(keyOf(message));
    if (!entry) {
      emit(workerError(message.requestId, "not_loaded", "Load the model before generating."));
      return;
    }
    try {
      const { tokenizer, model } = await entry;
      const { messages, sampling = {} } = message.request;
      const start = performance.now();
      let firstTokenAt: number | undefined;

      // The chat template turns messages into the exact text the model was trained on.
      // Thinking stays off until lesson 02-03.
      const prompt = renderChat(tokenizer, messages, { thinking: false });
      const inputs = tokenizer(prompt, { add_special_tokens: false });
      const inputTokens = (inputs.input_ids as Tensor).dims.at(-1) ?? 0;

      const maxNewTokens = sampling.maxNewTokens ?? 256;
      const sample = (sampling.temperature ?? 0) > 0;
      const output = (await model.generate({
        ...inputs,
        max_new_tokens: maxNewTokens,
        do_sample: sample,
        ...(sample ? { temperature: sampling.temperature, top_p: sampling.topP } : {}),
        // The streamer only times the first token for now. Lesson 02-02 streams text.
        streamer: new TextStreamer(tokenizer, {
          skip_prompt: true,
          callback_function: () => {},
          token_callback_function: () => void (firstTokenAt ??= performance.now()),
        }),
      })) as Tensor;

      // The output is prompt + new tokens. Keep only the new ones.
      const generated = output.slice(null, [inputTokens, output.dims.at(-1) ?? inputTokens]);
      const generatedIds = (generated.tolist() as bigint[][])[0] ?? [];
      const [text = ""] = tokenizer.batch_decode(generated, { skip_special_tokens: true });
      const usage = countUsage({ inputTokens, generatedIds });
      const end = performance.now();
      // Report the worker's own span under the caller's span, so it joins the same trace.
      const trace = message.request.traceContext;
      if (trace) {
        emit({
          type: "span",
          requestId: message.requestId,
          span: {
            traceId: trace.traceId,
            spanId: `${trace.spanId}.worker`,
            parentId: trace.spanId,
            name: "worker.generate",
            kind: "app",
            // performance.timeOrigin + now() is epoch time, so worker and page spans line up.
            startMs: performance.timeOrigin + start,
            endMs: performance.timeOrigin + end,
            status: "ok",
            attrs: {
              "workbench.ttft_ms": Math.round((firstTokenAt ?? end) - start),
              "workbench.decode_ms": Math.round(end - (firstTokenAt ?? end)),
              "workbench.device": message.device,
            },
            input: { prompt },
          },
        });
      }
      emit({
        type: "generated",
        requestId: message.requestId,
        result: {
          text: text.trim(),
          finishReason: usage.outputTokens >= maxNewTokens ? "length" : "stop",
          usage,
          ttftMs: (firstTokenAt ?? end) - start,
          durationMs: end - start,
        },
      });
    } catch (error) {
      // Out of memory, or WebGPU "device lost" after sleep: report it, and let the user reload.
      const text = error instanceof Error ? error.message : String(error);
      emit(workerError(message.requestId, "generate_failed", text));
    }
  };

  const dispose = async (request: DisposeRequest, emit: Emit) => {
    const key = keyOf(request);
    const entry = loaded.get(key);
    loaded.delete(key);
    // Frees the ONNX sessions, and with them the GPU buffers.
    if (entry) await (await entry.catch(() => undefined))?.model.dispose();
    emit({ type: "done", requestId: request.requestId });
  };

  return { load, generate, dispose, render: renderNotYet };
};
