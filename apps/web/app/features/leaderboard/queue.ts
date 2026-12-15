import type { Device, Dtype } from "@workbench/core/models";
import type { Strategy } from "../draft/strategies.ts";

/** One cell of the matrix, as it will run. */
export interface Job {
  readonly modelId: string;
  readonly device: Device;
  readonly dtype: Dtype;
  readonly strategy: Strategy;
  readonly thinks: boolean;
  readonly temperature: number;
  readonly repeats: number;
  readonly cases: "smoke" | "all";
  /** Cases × repeats. */
  readonly total: number;
}

export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";

export interface QueueItem {
  readonly key: string;
  readonly job: Job;
  readonly status: JobStatus;
  readonly done: number;
  /** When it started, and when its last case finished: the pace so far. */
  readonly startedAt?: number;
  readonly lastAt?: number;
  readonly error?: string;
}

export interface QueueState {
  readonly items: readonly QueueItem[];
}

export type QueueEvent =
  | { readonly type: "toggle"; readonly job: Job }
  | { readonly type: "start"; readonly key: string; readonly at: number }
  | { readonly type: "progress"; readonly key: string; readonly done: number; readonly at: number }
  | {
      readonly type: "finish";
      readonly key: string;
      readonly status: "done" | "failed" | "cancelled";
      readonly error?: string;
    }
  | { readonly type: "stop" }
  | { readonly type: "clear" };

export const initialQueue: QueueState = { items: [] };

export const jobKey = (j: Job): string =>
  [j.modelId, j.device, j.dtype, j.strategy, j.thinks, j.temperature, j.repeats, j.cases].join("|");

/** What has to be in memory to run a job. */
const weightsOf = (j: Job) => `${j.modelId}|${j.device}|${j.dtype}`;
const open = (item: QueueItem) => item.status === "queued" || item.status === "running";

/** Adds a job after the last one waiting on the same weights, so each model loads once. */
const insertByModel = (items: readonly QueueItem[], job: Job): QueueItem[] => {
  const item: QueueItem = { key: jobKey(job), job, status: "queued", done: 0 };
  const last = items.findLastIndex((i) => open(i) && weightsOf(i.job) === weightsOf(job));
  return last < 0 ? [...items, item] : items.toSpliced(last + 1, 0, item);
};

/** Every change to the queue, as a pure function. */
export const queueReducer = (state: QueueState, event: QueueEvent): QueueState => {
  const patch = (key: string, change: Partial<QueueItem>) => ({
    items: state.items.map((i) => (i.key === key && open(i) ? { ...i, ...change } : i)),
  });
  switch (event.type) {
    case "toggle": {
      const key = jobKey(event.job);
      const found = state.items.find((i) => i.key === key);
      if (found?.status === "running") return state;
      const others = state.items.filter((i) => i.key !== key);
      return { items: found?.status === "queued" ? others : insertByModel(others, event.job) };
    }
    case "start":
      return patch(event.key, { status: "running", startedAt: event.at, lastAt: event.at });
    case "progress":
      return patch(event.key, { done: event.done, lastAt: event.at });
    case "finish":
      return patch(event.key, {
        status: event.status,
        ...(event.error ? { error: event.error } : {}),
      });
    case "stop":
      return { items: state.items.map((i) => (open(i) ? { ...i, status: "cancelled" } : i)) };
    case "clear":
      return { items: state.items.filter(open) };
  }
};

/**
 * How long the open jobs will take. A running job goes by its pace so far, a waiting one
 * by `secondsPerCase` (a past run of it). Jobs with neither are counted, not guessed.
 */
export const secondsLeft = (
  items: readonly QueueItem[],
  secondsPerCase: (job: Job) => number | null,
): { readonly seconds: number; readonly unknown: number } => {
  let seconds = 0;
  let unknown = 0;
  for (const item of items.filter(open)) {
    const { job, done, startedAt, lastAt } = item;
    const paced =
      done > 0 && startedAt !== undefined && lastAt !== undefined
        ? (lastAt - startedAt) / 1000 / done
        : secondsPerCase(job);
    if (paced === null) unknown += 1;
    else seconds += paced * (job.total - done);
  }
  return { seconds, unknown };
};
