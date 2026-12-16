import {
  AutoModelForCausalLM,
  AutoTokenizer,
  env,
  InterruptableStoppingCriteria,
  TextStreamer,
  type Tensor,
  type PreTrainedModel,
  type PreTrainedTokenizer,
  type ProgressInfo,
} from "@huggingface/transformers";
import {
  countReasoning,
  countUsage,
  harmonyStep,
  initialHarmonyState,
  promptOpensThinking,
  splitHarmony,
  splitThinking,
  streamPrefix,
} from "@workbench/core/engine";
import type { TextRuntime } from "../worker/handler.ts";
import { constraintProcessor } from "./constrained.ts";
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

/**
 * The token IDs of <think> and </think>, when the tokenizer has them as single tokens
 * (Qwen3 does). Other families get -1, which never matches, so they count no reasoning.
 */
const thinkTags = (tokenizer: PreTrainedTokenizer) => {
  const id = (tag: string) => {
    const ids = tokenizer.encode(tag, { add_special_tokens: false });
    return ids.length === 1 ? Number(ids[0]) : -1;
  };
  return { open: id("<think>"), close: id("</think>") };
};

/** True for tokenizers with harmony's channel marker as one token (gpt-oss). */
const usesChannels = (tokenizer: PreTrainedTokenizer) =>
  tokenizer.encode("<|channel|>", { add_special_tokens: false }).length === 1;

/** Tokens in the message contents alone, without the template around them. */
const countContent = (
  tokenizer: PreTrainedTokenizer,
  messages: readonly { readonly content: string }[],
): number =>
  messages.reduce(
    (n, m) => n + tokenizer.encode(m.content, { add_special_tokens: false }).length,
    0,
  );

/** A loaded model and its tokenizer. */
export interface LoadedModel {
  readonly tokenizer: PreTrainedTokenizer;
  readonly model: PreTrainedModel;
}

const keyOf = (k: RuntimeKey) => `${k.modelId}|${k.device}|${k.dtype}`;

/** Turns a load failure into words. A blocked Hub shows up as a failed fetch. */
const loadFailure = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return /fetch|network/i.test(message)
    ? ({
        code: "download_failed",
        message: `Couldn't download from huggingface.co (${message}). A proxy or firewall may be blocking it.`,
      } as const)
    : ({ code: "load_failed", message } as const);
};

/**
 * The worker's model runtime, backed by Transformers.js. Loaded models are kept by
 * model × device × dtype, so a second load of the same model is instant.
 */
export const createTextRuntime = (): TextRuntime => {
  const loaded = new Map<string, Promise<LoadedModel>>();
  // Running generations, so abort can stop one by its request id.
  const running = new Map<string, InterruptableStoppingCriteria>();
  // Tokenizers are small and shared by every dtype and device of a model, so they're
  // cached by model id. render() needs only this, never the weights.
  const tokenizers = new Map<string, Promise<PreTrainedTokenizer>>();
  const getTokenizer = (modelId: string, onProgress?: (info: ProgressInfo) => void) => {
    const cached = tokenizers.get(modelId);
    if (cached) return cached;
    const pending = AutoTokenizer.from_pretrained(modelId, { progress_callback: onProgress });
    tokenizers.set(modelId, pending);
    pending.catch(() => tokenizers.delete(modelId));
    return pending;
  };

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
        getTokenizer(request.modelId, onProgress),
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
      const failure = loadFailure(error);
      emit(workerError(request.requestId, failure.code, failure.message));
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
      const { messages, sampling = {}, thinking = false, constraint } = message.request;
      const start = performance.now();
      let firstTokenAt: number | undefined;

      // The chat template turns messages into the exact text the model was trained on.
      // Qwen3's template reads `enable_thinking`; other templates ignore it.
      // A constraint applies from the first token, so a thinking model can't open its
      // <think> block: the output degenerates. Thinking is off for constrained calls.
      const prompt = renderChat(tokenizer, messages, { thinking: thinking && !constraint });
      const inputs = tokenizer(prompt, { add_special_tokens: false });
      const inputTokens = (inputs.input_ids as Tensor).dims.at(-1) ?? 0;

      const maxNewTokens = sampling.maxNewTokens ?? 256;
      const sample = (sampling.temperature ?? 0) > 0;

      // Stream text in batches of about 16 ms (one frame), not one message per token,
      // so the main thread isn't flooded. The streamer decodes the text, which keeps
      // multi-byte characters and emoji whole.
      const constrained = constraint !== undefined;
      let pending = message.stream ? streamPrefix(prompt, { constrained }) : "";
      let timer: ReturnType<typeof setTimeout> | undefined;
      let lastFlush = performance.now();
      const flush = () => {
        clearTimeout(timer);
        timer = undefined;
        lastFlush = performance.now();
        if (!pending) return;
        emit({ type: "token", requestId: message.requestId, text: pending });
        pending = "";
      };
      // gpt-oss's channel markers are special tokens, which the streamer drops by default.
      const channels = usesChannels(tokenizer);
      let channel = initialHarmonyState;
      const stopping = new InterruptableStoppingCriteria();
      running.set(message.requestId, stopping);

      let output: Tensor;
      try {
        output = (await model.generate({
          ...inputs,
          max_new_tokens: maxNewTokens,
          do_sample: sample,
          ...(sample ? { temperature: sampling.temperature, top_p: sampling.topP } : {}),
          ...(sampling.repetitionPenalty ? { repetition_penalty: sampling.repetitionPenalty } : {}),
          // Constrained decoding: a fresh processor per call (lesson 03-03).
          ...(constraint ? { logits_processor: constraintProcessor(tokenizer, constraint) } : {}),
          // Stop really stops: the worker ends the generation, not just the UI.
          stopping_criteria: stopping,
          streamer: new TextStreamer(tokenizer, {
            skip_prompt: true,
            skip_special_tokens: !channels,
            callback_function: (piece: string) => {
              if (!message.stream) return;
              let text = piece;
              if (channels) [channel, text] = harmonyStep(channel, piece);
              pending += text;
              // Flush from here once a frame's worth has built up. On WASM the model keeps
              // this worker busy until generation ends, so a timer alone would never fire
              // and the whole draft would arrive at once. The timer sends the tail.
              if (performance.now() - lastFlush >= 16) flush();
              else timer ??= setTimeout(flush, 16);
            },
            token_callback_function: () => void (firstTokenAt ??= performance.now()),
          }),
        })) as Tensor;
      } finally {
        running.delete(message.requestId);
        clearTimeout(timer);
        flush();
      }

      // The output is prompt + new tokens. Keep only the new ones.
      const generated = output.slice(null, [inputTokens, output.dims.at(-1) ?? inputTokens]);
      const generatedIds = (generated.tolist() as bigint[][])[0] ?? [];
      const [decoded = ""] = tokenizer.batch_decode(generated, { skip_special_tokens: true });
      // Thinking is split from the answer, and its tokens are counted from the IDs.
      // A template that opens <think> itself (Qwen3 4B Thinking) means the reply starts mid-thought.
      const opened = promptOpensThinking(prompt, { constrained });
      // gpt-oss marks reasoning with special tokens (channels), so read those from a second decode.
      const [raw = ""] = tokenizer.batch_decode(generated, { skip_special_tokens: false });
      const harmony = splitHarmony(raw);
      const split = harmony ?? splitThinking([decoded], { opened });
      const usage = countUsage({
        inputTokens,
        generatedIds,
        reasoningTokens: harmony
          ? tokenizer.encode(harmony.thinking, { add_special_tokens: false }).length
          : countReasoning(generatedIds, thinkTags(tokenizer), { opened }),
      });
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
              "workbench.aborted": stopping.interrupted,
              "workbench.device": message.device,
              "workbench.constraint_type": constraint?.type ?? "none",
              // What the template and system prompt add to every call.
              "workbench.prompt_overhead_tokens": inputTokens - countContent(tokenizer, messages),
            },
            input: { prompt },
          },
        });
      }
      emit({
        type: "generated",
        requestId: message.requestId,
        result: {
          text: split.answer.trim(),
          ...(split.thinking.trim() ? { reasoning: split.thinking.trim() } : {}),
          finishReason: stopping.interrupted
            ? "abort"
            : usage.outputTokens >= maxNewTokens
              ? "length"
              : "stop",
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

  /** The exact text the model reads, and its token counts: total and content only. */
  const render: TextRuntime["render"] = async (request, emit) => {
    try {
      const tokenizer = await getTokenizer(request.modelId);
      const text = renderChat(tokenizer, request.messages, { thinking: false });
      const inputTokens = tokenizer.encode(text, { add_special_tokens: false }).length;
      emit({
        type: "rendered",
        requestId: request.requestId,
        prompt: { text, inputTokens, contentTokens: countContent(tokenizer, request.messages) },
      });
    } catch (error) {
      const failure = loadFailure(error);
      emit(workerError(request.requestId, failure.code, failure.message));
    }
  };

  /** Stops a running generation. It still replies, with what it wrote and its usage. */
  const abort: TextRuntime["abort"] = async (request, emit) => {
    running.get(request.targetId)?.interrupt();
    emit({ type: "done", requestId: request.requestId });
  };

  /** Every model this worker still holds: loaded and never disposed. */
  const loadedModels: TextRuntime["loadedModels"] = async (request, emit) => {
    const models = [...loaded.keys()].map((key) => {
      const [modelId = "", device, dtype] = key.split("|");
      return {
        modelId,
        device: device as RuntimeKey["device"],
        dtype: dtype as RuntimeKey["dtype"],
      };
    });
    emit({ type: "loaded-models", requestId: request.requestId, models });
  };

  return { load, generate, dispose, render, abort, loadedModels };
};
