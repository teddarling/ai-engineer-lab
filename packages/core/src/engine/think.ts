/**
 * Splits a thinking model's output into its thinking and its answer, as chunks arrive.
 * Qwen3 writes `<think>…</think>` before the answer. A tag can be split across chunks
 * ("<thi" + "nk>"), so this is an incremental parser, not a regex run on each chunk.
 */

const OPEN = "<think>";
const CLOSE = "</think>";

export interface ThinkState {
  /** start: haven't seen enough to know. thinking: inside the block. answer: after it (or no block). */
  readonly phase: "start" | "thinking" | "answer";
  readonly thinking: string;
  readonly answer: string;
  /** Text held back because it might be the start of a tag. */
  readonly pending: string;
}

export const initialThinkState: ThinkState = {
  phase: "start",
  thinking: "",
  answer: "",
  pending: "",
};

/** How many characters at the end of `text` could be the start of `tag`. */
const partialTagLength = (text: string, tag: string): number => {
  for (let n = Math.min(tag.length - 1, text.length); n > 0; n--) {
    if (tag.startsWith(text.slice(-n))) return n;
  }
  return 0;
};

/** The answer never starts with the blank lines that follow </think>. */
const appendAnswer = (answer: string, text: string) => answer + (answer ? text : text.trimStart());

/** Adds one chunk. Pure: the old state and a chunk in, the new state out. */
export const thinkStep = (state: ThinkState, chunk: string): ThinkState => {
  const text = state.pending + chunk;
  switch (state.phase) {
    case "start": {
      const lead = text.trimStart();
      if (lead.startsWith(OPEN)) {
        return thinkStep({ ...state, phase: "thinking", pending: "" }, lead.slice(OPEN.length));
      }
      // Still blank, or still could be "<think>": wait for more.
      if (lead === "" || OPEN.startsWith(lead)) return { ...state, pending: text };
      return thinkStep({ ...state, phase: "answer", pending: "" }, text);
    }
    case "thinking": {
      const end = text.indexOf(CLOSE);
      if (end >= 0) {
        return thinkStep(
          { ...state, phase: "answer", thinking: state.thinking + text.slice(0, end), pending: "" },
          text.slice(end + CLOSE.length),
        );
      }
      const keep = partialTagLength(text, CLOSE);
      return {
        ...state,
        thinking: state.thinking + text.slice(0, text.length - keep),
        pending: text.slice(text.length - keep),
      };
    }
    case "answer":
      return { ...state, answer: appendAnswer(state.answer, text), pending: "" };
  }
};

/** Releases text held back at the end of the stream: it wasn't a tag after all. */
export const finishThinking = (state: ThinkState): ThinkState =>
  state.pending === ""
    ? state
    : state.phase === "thinking"
      ? { ...state, thinking: state.thinking + state.pending, pending: "" }
      : {
          ...state,
          phase: "answer",
          answer: appendAnswer(state.answer, state.pending),
          pending: "",
        };

/**
 * Some templates open the think block themselves, at the end of the prompt (Qwen3 4B
 * Thinking ends its prompt with "<think>\n"). Then the reply starts mid-thought, with no
 * opening tag to find, and the parser has to start inside the block.
 *
 * Except under a constraint: it applies from the first token, so the reply is all answer,
 * whatever the prompt opened.
 */
export const promptOpensThinking = (
  prompt: string,
  opts: { readonly constrained?: boolean } = {},
): boolean => !opts.constrained && prompt.trimEnd().endsWith(OPEN);

/**
 * What a stream sends before the first token. When the prompt opened the think block, the
 * reply has no opening tag and the stream's reader never sees the prompt, so the stream
 * supplies the tag and thinkStep works unchanged.
 */
export const streamPrefix = (
  prompt: string,
  opts: { readonly constrained?: boolean } = {},
): string => (promptOpensThinking(prompt, opts) ? OPEN : "");

/** Splits a whole list of chunks. `opened`: the prompt already opened the think block. */
export const splitThinking = (
  chunks: readonly string[],
  opts: { readonly opened?: boolean } = {},
): ThinkState =>
  finishThinking(
    chunks.reduce(
      thinkStep,
      opts.opened ? { ...initialThinkState, phase: "thinking" } : initialThinkState,
    ),
  );

const ANALYSIS = "<|channel|>analysis<|message|>";
const FINAL = "<|channel|>final<|message|>";
/** Drops the end-of-message marker and anything after it. */
const stripEnd = (t: string) => t.replace(/<\|(end|return|call|start)\|>[\s\S]*$/, "").trim();

/**
 * gpt-oss doesn't use think tags. It writes "channels" (the harmony format): reasoning in
 * an analysis channel, the answer in a final one, marked with special tokens. Decode with
 * special tokens kept, then split here. Without a final channel (cut off while reasoning),
 * everything is thinking. Returns null for text that isn't in this format.
 */
export const splitHarmony = (
  raw: string,
): { readonly thinking: string; readonly answer: string } | null => {
  if (!raw.includes("<|channel|>")) return null;
  const at = raw.lastIndexOf(FINAL);
  const start = raw.indexOf(ANALYSIS);
  const thinking =
    start >= 0 ? stripEnd(raw.slice(start + ANALYSIS.length, at >= 0 ? at : undefined)) : "";
  return { thinking, answer: at >= 0 ? stripEnd(raw.slice(at + FINAL.length)) : "" };
};

/** Where a streamed harmony reply is: in a message header, or in a message body. */
export interface HarmonyState {
  /** The header so far, or null inside a body. */
  readonly header: string | null;
  readonly thinking: boolean;
}

export const initialHarmonyState: HarmonyState = { header: null, thinking: false };

/**
 * splitHarmony for a stream: rewrites the channels as a think block, so whatever reads
 * the stream needs only thinkStep. The streamer sends each special token as a piece of
 * its own. Pure: the old state and a piece in, the new state and the text to show out.
 */
export const harmonyStep = (
  state: HarmonyState,
  piece: string,
): readonly [HarmonyState, string] => {
  if (piece === "<|message|>") {
    if (state.header?.trim() === "final")
      return [{ header: null, thinking: false }, state.thinking ? CLOSE : ""];
    return [{ header: null, thinking: true }, state.thinking ? "" : OPEN];
  }
  // Every other marker ends a body or starts a header, and neither is shown.
  if (/^<\|[^|]+\|>$/.test(piece)) return [{ ...state, header: "" }, ""];
  return state.header === null ? [state, piece] : [{ ...state, header: state.header + piece }, ""];
};
