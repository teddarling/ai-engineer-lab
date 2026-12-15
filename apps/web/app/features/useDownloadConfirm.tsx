import { listCachedWeights } from "@workbench/browser/inference";
import { weightsKey, type Dtype, type ModelEntry } from "@workbench/core/models";
import { useCallback, useEffect, useRef, useState } from "react";
import { DownloadConfirm, type DownloadQuestion } from "~/components/download-confirm";

/**
 * The opt-in rule for every page that loads a model: an opt-in model (12 GB) never starts
 * downloading because it was picked in a menu. `confirmDownload` resolves true at once for
 * other models and for ones already downloaded; otherwise it shows `confirmPrompt` and waits.
 */
export const useDownloadConfirm = () => {
  const [question, setQuestion] = useState<DownloadQuestion | null>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  // Leaving the page is a no.
  useEffect(() => () => answer.current?.(false), []);

  const confirmDownload = useCallback(async (model: ModelEntry, dtype: Dtype): Promise<boolean> => {
    if (!model.optIn) return true;
    const bytes = model.dtypes[dtype];
    if (bytes === undefined) return true; // nothing to download: loading says why
    if ((await listCachedWeights([model])).has(weightsKey(model.id, dtype))) return true;
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setQuestion({ label: model.label, bytes });
    });
  }, []);

  const onAnswer = (yes: boolean) => {
    setQuestion(null);
    answer.current?.(yes);
    answer.current = null;
  };
  const confirmPrompt = question ? (
    <DownloadConfirm question={question} onAnswer={onAnswer} />
  ) : null;
  return { confirmDownload, confirmPrompt };
};
