import { createMemoryDb, listEvalResults, getEvalRun } from "@workbench/db";
import { createTracer } from "@workbench/tracing";
import { createDbSink } from "@workbench/tracing/db";
import { describe, expect, it } from "vitest";
import { tokensPerPass } from "./efficiency.ts";
import { defineEval, runEval } from "./run.ts";
import { hasCta, parses } from "./scorers.ts";

const dataset = {
  name: "tiny",
  version: 1,
  cases: [
    { id: "A", input: { brief: "one" }, tags: [] },
    { id: "B", input: { brief: "two" }, tags: [] },
  ],
};
const metrics = {
  inputTokens: 100,
  outputTokens: 50,
  reasoningTokens: 0,
  durationMs: 500,
  outputTokensPerSec: 100,
};

/** A fake task: case A gets a plan with a cta, case B gets prose. */
const tiny = defineEval<{ calls: string[] }>({
  name: "tiny-eval",
  dataset,
  scorers: [parses, hasCta],
  task: async (c, context) => {
    context.calls.push(c.id);
    return c.id === "A"
      ? { text: '{"cta":"Follow"}', json: { cta: "Follow" }, metrics }
      : { text: "Sure! Here's a plan", json: undefined, metrics };
  },
});

const setup = async () => {
  const db = await createMemoryDb();
  const tracer = createTracer({ sinks: [createDbSink(db)] });
  const context = { calls: [] as string[] };
  const runId = await runEval(tiny, {
    db,
    tracer,
    context,
    run: { model: "fake", device: "wasm", dtype: "q4", variant: "prompt" },
    newId: () => "r1",
  });
  return { db, runId, context };
};

describe("runEval", () => {
  // Assessment 03.8
  it("writes one run row and one result per case × scorer, each with a trace id", async () => {
    const { db, runId, context } = await setup();
    expect(context.calls).toEqual(["A", "B"]);
    const run = await getEvalRun(db, runId);
    expect(run).toMatchObject({
      name: "tiny-eval",
      datasetId: "tiny@1",
      variant: "prompt",
      status: "done",
    });
    const results = await listEvalResults(db, runId);
    expect(results).toHaveLength(4);
    expect(results.every((r) => r.traceId)).toBe(true);
    expect(results.map((r) => `${r.caseId}.${r.scorer}=${r.score}`)).toEqual([
      "A.hasCta=1",
      "A.parses=1",
      "B.hasCta=0",
      "B.parses=0",
    ]);
  });

  // Assessment 03.8b
  it("stores each case's tokens and speed, and tokensPerPass divides all tokens by passes", async () => {
    const { db, runId } = await setup();
    const results = await listEvalResults(db, runId);
    expect(results[0]?.metrics).toEqual(metrics);
    // Two cases × 150 tokens, one passes: 300 tokens per valid result.
    expect(tokensPerPass(results, "parses")).toBe(300);
    expect(
      tokensPerPass(
        results.filter((r) => r.caseId === "B"),
        "parses",
      ),
    ).toBeNull();
  });
});

describe("runEval with repeats", () => {
  it("runs every case each repeat, and stores repeats and the dataset hash", async () => {
    const db = await createMemoryDb();
    const context = { calls: [] as string[] };
    const runId = await runEval(tiny, {
      db,
      tracer: createTracer({ sinks: [createDbSink(db)] }),
      context,
      run: { model: "fake", device: "wasm", dtype: "q4", variant: "prompt", tier: "G1" },
      repeats: 3,
      newId: () => "r3",
    });
    expect(context.calls).toEqual(["A", "B", "A", "B", "A", "B"]);
    expect(await getEvalRun(db, runId)).toMatchObject({
      repeats: 3,
      tier: "G1",
      datasetHash: expect.stringMatching(/^[0-9a-f]{8}$/),
    });
    const results = await listEvalResults(db, runId);
    expect(results).toHaveLength(12);
    expect(new Set(results.map((r) => r.repeat))).toEqual(new Set([0, 1, 2]));
  });
});

describe("runEval when the engine fails", () => {
  // A lost device or an unloaded model isn't the model getting the answer wrong.
  it("ends the run as failed, and doesn't score the case it couldn't run", async () => {
    const db = await createMemoryDb();
    const calls: string[] = [];
    const broken = defineEval<null>({
      name: "broken-eval",
      dataset,
      scorers: [parses],
      task: async (c) => {
        calls.push(c.id);
        return calls.length === 1
          ? { text: "{}", json: {}, metrics }
          : { text: "", json: undefined, metrics, error: "device lost" };
      },
    });
    const errors: string[] = [];
    const runId = await runEval(broken, {
      db,
      tracer: createTracer({ sinks: [createDbSink(db)] }),
      context: null,
      run: { model: "fake", device: "webgpu", dtype: "q4", variant: "v2" },
      repeats: 3,
      onError: (message) => errors.push(message),
    });
    expect(calls).toEqual(["A", "B"]);
    expect(await getEvalRun(db, runId)).toMatchObject({ status: "failed" });
    expect((await listEvalResults(db, runId)).map((r) => r.caseId)).toEqual(["A"]);
    expect(errors).toEqual(["device lost"]);
  });
});
