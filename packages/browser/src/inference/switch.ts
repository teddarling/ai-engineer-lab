import type { TextEngine } from "@workbench/core/engine";
import type { ModelEntry, RuntimeChoice } from "@workbench/core/models";

/**
 * Keeps at most one text engine alive. Switching disposes the current engine first (the
 * worker frees its ONNX sessions, and with them the GPU buffers), then creates the next.
 * Two models loaded at once can run a G1 machine out of GPU memory, and nothing warns
 * you: the tab slows down, then the device is lost.
 *
 * Switches take turns: two in the same instant would both find nothing to dispose, and
 * both load. The last one asked for is the one left alive.
 */
export const createModelSwitcher = (
  create: (model: ModelEntry, choice: RuntimeChoice) => TextEngine,
) => {
  let current: { readonly key: string; readonly engine: TextEngine } | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  /** Runs after every switch before it, whether that one worked or not. */
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  };
  return Object.freeze({
    /** The engine for this model × device × dtype; the old one is disposed first. */
    switchTo: (model: ModelEntry, choice: RuntimeChoice): Promise<TextEngine> =>
      inTurn(async () => {
        const key = `${model.id}|${choice.device}|${choice.dtype}`;
        if (current?.key === key) return current.engine;
        const previous = current;
        current = undefined;
        await previous?.engine.dispose(); // free the old weights before the new ones load
        const engine = create(model, choice);
        current = { key, engine };
        return engine;
      }),
    /** Frees the current model, if one is loaded. */
    dispose: (): Promise<void> =>
      inTurn(async () => {
        const previous = current;
        current = undefined;
        await previous?.engine.dispose();
      }),
  });
};
