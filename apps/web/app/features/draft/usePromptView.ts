import { renderPrompt } from "@workbench/browser/inference";
import type { ChatMessage } from "@workbench/core/engine";
import { useEffect, useState } from "react";
import type { TemplateView } from "~/components/template-viewer";
import { getInferenceClient } from "~/inference-client";

/**
 * Renders `messages` with each model's chat template, 300 ms after the last change,
 * so the token counter follows the brief as it's typed.
 */
export const usePromptViews = (
  modelIds: readonly string[],
  messages: readonly ChatMessage[],
): Readonly<Record<string, TemplateView | null>> => {
  const [views, setViews] = useState<Record<string, TemplateView | null>>({});
  const key = JSON.stringify([modelIds, messages]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const client = getInferenceClient();
      const entries = await Promise.all(
        modelIds.map(async (id) => [id, await renderPrompt(client, id, messages)] as const),
      );
      if (!cancelled) setViews(Object.fromEntries(entries));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // `key` stands for both arrays, compared by value: new arrays with the same
    // contents mustn't render again.
  }, [key]);

  return views;
};
