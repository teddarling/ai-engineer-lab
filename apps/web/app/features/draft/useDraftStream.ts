import type { SamplingParams } from "@workbench/core/engine";
import {
  finishThinking,
  initialStreamState,
  initialThinkState,
  streamReducer,
  thinkStep,
} from "@workbench/core/engine";
import type { CapabilityProfile, ModelEntry } from "@workbench/core/models";
import { chooseRuntime } from "@workbench/core/models";
import { saveBrief, saveDraft } from "@workbench/db";
import { useCallback, useReducer, useRef } from "react";
import { getDb } from "~/database";
import { getTextEngine } from "~/engines";
import { getTracer } from "~/tracer";
import { buildDraftMessages, PROMPT_VERSION } from "./prompts";

/**
 * Streams a draft into React. The reducer holds every state change; this hook is the
 * thin runner at the edge: it starts the engine's stream, feeds each chunk to the
 * reducer, and saves the draft when the stream ends.
 */
export const useDraftStream = (opts: {
  readonly model: ModelEntry;
  readonly profile: CapabilityProfile;
  readonly sampling: SamplingParams;
  readonly thinking: boolean;
  /** Stretch (lab 02): a system prompt from a saved preset. */
  readonly system?: string;
}) => {
  const [state, dispatch] = useReducer(streamReducer, initialStreamState);
  const controller = useRef<AbortController | null>(null);
  const { model, profile, sampling, thinking, system } = opts;

  const draft = useCallback(
    async (brief: string, source: "typed" | "spoken" = "typed") => {
      if (controller.current) return; // one at a time; the reducer would ignore it too
      const abort = new AbortController();
      controller.current = abort;
      dispatch({ type: "start" });

      const engine = await getTextEngine(model, chooseRuntime(profile, model));
      const loaded = await engine.load();
      if (!loaded.ok) {
        dispatch({ type: "error", message: loaded.error.message });
        controller.current = null;
        return;
      }

      const tracer = getTracer();
      const briefId = crypto.randomUUID();
      // The answer is collected here too: reading `state` in this async function would
      // see the value from when it started (a stale closure). The reducer is for React.
      // It goes through the same think splitter, so thinking is never saved.
      let split = initialThinkState;
      let status: "done" | "aborted" | null = null;
      const traceId = await tracer.span("draft", "app", async (span) => {
        span.set({
          "workbench.prompt_version": PROMPT_VERSION,
          "workbench.brief_source": source,
          "workbench.thinking": thinking,
        });
        span.setInput(brief);
        const messages = [...buildDraftMessages(brief, system)];
        const request = { messages, sampling, thinking, traceContext: span };
        for await (const chunk of engine.stream(request, abort.signal)) {
          dispatch(chunk);
          if (chunk.type === "token" && !abort.signal.aborted) split = thinkStep(split, chunk.text);
          if (chunk.type === "done") status = abort.signal.aborted ? "aborted" : "done";
          if (chunk.type === "error") span.fail(chunk.message);
        }
        split = finishThinking(split);
        span.setOutput(split.answer);
        return span.traceId;
      });
      controller.current = null;
      if (!status) return;

      // The draft row links to its trace, so the trace is written first.
      await tracer.flush();
      const db = await getDb();
      await saveBrief(db, { id: briefId, text: brief, source });
      await saveDraft(db, {
        id: crypto.randomUUID(),
        briefId,
        text: split.answer,
        modelId: model.id,
        promptVersion: PROMPT_VERSION,
        status,
        traceId,
      });
    },
    [model, profile, sampling, thinking, system],
  );

  /** Stops the worker's generation. The partial draft stays, and is saved as aborted. */
  const stop = useCallback(() => {
    controller.current?.abort();
    dispatch({ type: "abort" });
  }, []);

  return { state, draft, stop };
};
