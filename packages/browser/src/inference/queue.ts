/**
 * A tiny async queue: push values from callbacks, read them with `for await`.
 * It's how worker events (callbacks) become an AsyncIterable.
 */
export const createQueue = <T>(): {
  readonly push: (value: T) => void;
  readonly end: () => void;
} & AsyncIterable<T> => {
  const items: T[] = [];
  let ended = false;
  let wake: (() => void) | undefined;
  const notify = () => {
    wake?.();
    wake = undefined;
  };
  return {
    push: (value) => {
      items.push(value);
      notify();
    },
    end: () => {
      ended = true;
      notify();
    },
    async *[Symbol.asyncIterator]() {
      while (true) {
        const next = items.shift();
        if (next !== undefined) yield next;
        else if (ended) return;
        else await new Promise<void>((resolve) => (wake = resolve));
      }
    },
  };
};
