import { describe, expect, it } from "vitest";
import { initialQueue, jobKey, queueReducer, secondsLeft, type Job } from "./queue.ts";

const job = (modelId: string, strategy: Job["strategy"]): Job => ({
  modelId,
  strategy,
  device: "webgpu",
  dtype: "q4f16",
  thinks: false,
  temperature: 0,
  repeats: 3,
  cases: "smoke",
  total: 15,
});
const queueOf = (...jobs: Job[]) =>
  jobs.reduce((state, j) => queueReducer(state, { type: "toggle", job: j }), initialQueue);

describe("queueReducer", () => {
  it("groups work by model, so each one loads once", () => {
    const q = queueOf(job("a", "v2"), job("b", "v2"), job("a", "repair"), job("b", "repair"));
    expect(q.items.map((i) => `${i.job.modelId}:${i.job.strategy}`)).toEqual([
      "a:v2",
      "a:repair",
      "b:v2",
      "b:repair",
    ]);
  });

  it("a second click takes a job back out", () => {
    expect(queueOf(job("a", "v2"), job("a", "v2")).items).toEqual([]);
  });

  it("stop cancels what's running and everything waiting", () => {
    const key = jobKey(job("a", "v2"));
    let q = queueReducer(queueOf(job("a", "v2"), job("b", "v2")), { type: "start", key, at: 0 });
    q = queueReducer(q, { type: "stop" });
    expect(q.items.map((i) => i.status)).toEqual(["cancelled", "cancelled"]);
  });

  it("a failed job keeps its error and leaves the rest queued", () => {
    const key = jobKey(job("a", "v2"));
    const q = queueReducer(queueOf(job("a", "v2"), job("b", "v2")), {
      type: "finish",
      key,
      status: "failed",
      error: "Out of memory",
    });
    expect(q.items[0]).toMatchObject({ status: "failed", error: "Out of memory" });
    expect(q.items[1]?.status).toBe("queued");
  });

  it("queueing again replaces a finished job", () => {
    const key = jobKey(job("a", "v2"));
    const done = queueReducer(queueOf(job("a", "v2")), { type: "finish", key, status: "done" });
    const again = queueReducer(done, { type: "toggle", job: job("a", "v2") });
    expect(again.items.map((i) => i.status)).toEqual(["queued"]);
  });
});

describe("secondsLeft", () => {
  it("uses the pace so far for the running job, and past runs for the waiting ones", () => {
    const key = jobKey(job("a", "v2"));
    let q = queueReducer(queueOf(job("a", "v2"), job("b", "v2")), { type: "start", key, at: 0 });
    q = queueReducer(q, { type: "progress", key, done: 5, at: 10_000 });
    expect(secondsLeft(q.items, () => 2)).toEqual({ seconds: 20 + 30, unknown: 0 });
  });

  it("says how many jobs it can't time, rather than guess", () => {
    expect(secondsLeft(queueOf(job("a", "v2")).items, () => null)).toEqual({
      seconds: 0,
      unknown: 1,
    });
  });
});
