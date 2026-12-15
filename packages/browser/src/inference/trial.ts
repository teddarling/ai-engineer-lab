import { speedOf, type TextEngine } from "@workbench/core/engine";
import type { ModelEntry, RuntimeChoice, TrialOutcome } from "@workbench/core/models";

type SwitchTo = (model: ModelEntry, choice: RuntimeChoice) => Promise<TextEngine>;

/**
 * The only real test of "does this model fit here?": load it and write a few tokens. The
 * browser can't report VRAM, and a model that fits on paper can still fail (out of
 * memory, a per-buffer limit). On failure, the previous model is loaded again, so the
 * app keeps working with what it had.
 */
export const trialLoad = async (opts: {
  readonly switchTo: SwitchTo;
  readonly model: ModelEntry;
  readonly choice: RuntimeChoice;
  /** What to go back to if the trial fails. */
  readonly previous?: { readonly model: ModelEntry; readonly choice: RuntimeChoice };
  readonly onProgress?: (loaded: number, total: number) => void;
}): Promise<TrialOutcome> => {
  const engine = await opts.switchTo(opts.model, opts.choice);
  const loaded = await engine.load((p) => opts.onProgress?.(p.loaded, p.total));
  const reply = loaded.ok
    ? await engine.generate({
        messages: [{ role: "user", content: "Count from one to ten." }],
        sampling: { maxNewTokens: 24 },
      })
    : loaded;
  if (reply.ok) {
    return {
      ok: true,
      tokensPerSec: speedOf(reply.value).outputTokensPerSec,
      loadMs: loaded.ok ? loaded.value.loadMs : 0,
    };
  }
  if (opts.previous) await (await opts.switchTo(opts.previous.model, opts.previous.choice)).load();
  const failed = { ok: false, error: reply.error.message } as const;
  return reply.error.code === "download_failed" ? { ...failed, downloadFailed: true } : failed;
};
