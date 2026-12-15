import { useEffect, useReducer, useRef, useState } from "react";
import { initialQueue, queueReducer, type Job } from "./queue";
import { runJob } from "./run-job";

/**
 * The thin runner around queueReducer: runs the waiting jobs one at a time. Leaving the
 * page stops it, because a queue nobody can see would keep the GPU.
 */
export const useQueue = (opts: {
  readonly scripted: boolean;
  readonly tier: string;
  readonly onJobEnd: () => Promise<void>;
}) => {
  const [state, dispatch] = useReducer(queueReducer, initialQueue);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const start = async () => {
    if (controller.current) return; // a second click in the same instant
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true);
    try {
      for (const { key, job, status } of state.items) {
        if (status !== "queued") continue;
        if (abort.signal.aborted) break;
        dispatch({ type: "start", key, at: Date.now() });
        const outcome = await runJob(job, {
          scripted: opts.scripted,
          tier: opts.tier,
          signal: abort.signal,
          onProgress: (done) => dispatch({ type: "progress", key, done, at: Date.now() }),
          onNote: setNote,
        }).catch((error: unknown) => ({ status: "failed" as const, error: String(error) }));
        dispatch({ type: "finish", key, ...outcome });
        await opts.onJobEnd();
      }
    } finally {
      controller.current = null;
      setRunning(false);
      setStopping(false);
      setNote(null);
    }
  };

  const stop = () => {
    controller.current?.abort();
    setStopping(true);
    dispatch({ type: "stop" });
  };
  const toggle = (job: Job) => dispatch({ type: "toggle", job });
  const clear = () => dispatch({ type: "clear" });
  return { items: state.items, running, stopping, note, start, stop, toggle, clear };
};
