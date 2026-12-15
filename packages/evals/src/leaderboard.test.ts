import { describe, expect, it } from "vitest";
import {
  EVERY_SCORER,
  leaderboard,
  sortRows,
  withEveryScorer,
  type BoardRun,
} from "./leaderboard.ts";

const metrics = (ms: number, extra: object = {}) => ({
  inputTokens: 100,
  outputTokens: 50,
  reasoningTokens: 0,
  durationMs: ms,
  outputTokensPerSec: 50,
  ...extra,
});
/** One string per case: a "1" or "0" per repeat. */
const results = (cases: Record<string, string>, ms = 1000, extra: object = {}) =>
  Object.entries(cases).flatMap(([caseId, passes]) =>
    [...passes].flatMap((p, repeat) =>
      ["schemaValid", "durationWithin"].map((scorer) => ({
        caseId,
        scorer,
        repeat,
        score: scorer === "schemaValid" ? Number(p) : caseId === "A" ? 1 : 0,
        metrics: metrics(ms, extra),
      })),
    ),
  );
const run = (id: string, over: Partial<BoardRun> = {}): BoardRun => ({
  id,
  model: "m",
  device: "webgpu",
  dtype: "q4f16",
  variant: "v2",
  status: "done",
  source: "local",
  machine: null,
  tier: "G2",
  datasetHash: "aaaaaaaa",
  loadMs: null,
  loadFrom: null,
  ...over,
});
const opts = { caseIds: ["A", "B"], scorer: "schemaValid", datasetHash: "aaaaaaaa" };

describe("leaderboard", () => {
  it("compares the same cases: a full run counts in the subset, on the subset's cases only", () => {
    const full = { run: run("full"), results: results({ A: "1", B: "1", C: "0" }) };
    expect(leaderboard([full], opts)[0]).toMatchObject({
      passRate: 1,
      tokensPerPass: 150,
      cases: 2,
    });
  });

  it("leaves out a run that didn't run every case in view", () => {
    const part = { run: run("part"), results: results({ A: "1" }) };
    expect(leaderboard([part], opts)).toEqual([]);
  });

  it("leaves out failed, cancelled, and unfinished runs", () => {
    const entries = (["failed", "cancelled", "running"] as const).map((status) => ({
      run: run(status, { status, variant: status }),
      results: results({ A: "1", B: "1" }),
    }));
    expect(leaderboard(entries, opts)).toEqual([]);
  });

  it("counts flaky cases, and a case passes only if every repeat did", () => {
    const x3 = { run: run("x3"), results: results({ A: "110", B: "111" }) };
    expect(leaderboard([x3], opts)[0]).toMatchObject({ passRate: 0.5, flaky: 1, repeats: 3 });
  });

  it("has no flaky count from a single repeat: it can't know", () => {
    const x1 = { run: run("x1"), results: results({ A: "1", B: "0" }) };
    expect(leaderboard([x1], opts)[0]?.flaky).toBeNull();
  });

  it("keeps the newest run per machine, model, weights, and variant", () => {
    const entries = [
      { run: run("new"), results: results({ A: "1", B: "1" }) },
      { run: run("old"), results: results({ A: "0", B: "0" }) },
      { run: run("q4", { dtype: "q4" }), results: results({ A: "1", B: "0" }) },
      {
        run: run("theirs", { source: "reference", machine: "M4" }),
        results: results({ A: "1", B: "0" }),
      },
    ];
    expect(leaderboard(entries, opts).map((r) => r.id)).toEqual(["new", "q4", "theirs"]);
  });

  it("marks a run from another version of the dataset", () => {
    const old = {
      run: run("old", { datasetHash: "bbbbbbbb" }),
      results: results({ A: "1", B: "1" }),
    };
    expect(leaderboard([old], opts)[0]?.otherDataset).toBe(true);
  });

  it("reads cold and warm load times from the runs on the same weights", () => {
    const pass = results({ A: "1", B: "1" });
    const entries = [
      { run: run("warm", { loadFrom: "cache", loadMs: 1500 }), results: pass },
      {
        run: run("cold", { loadFrom: "download", loadMs: 60_000, variant: "repair" }),
        results: pass,
      },
    ];
    expect(leaderboard(entries, opts)[0]).toMatchObject({ coldLoadMs: 60_000, warmLoadMs: 1500 });
  });

  it("has TTFT only for runs that recorded it", () => {
    const old = { run: run("old"), results: results({ A: "1", B: "1" }) };
    const now = { run: run("now"), results: results({ A: "1", B: "1" }, 1000, { ttftMs: 40 }) };
    expect(leaderboard([old], opts)[0]?.medianTtftMs).toBeNull();
    expect(leaderboard([now], opts)[0]?.medianTtftMs).toBe(40);
  });

  it("can score on every scorer at once: valid isn't good", () => {
    const all = { run: run("all"), results: results({ A: "1", B: "1" }) };
    expect(leaderboard([all], { ...opts, scorer: EVERY_SCORER })[0]?.passRate).toBe(0.5);
    const synthetic = withEveryScorer(all.results).filter((r) => r.scorer === EVERY_SCORER);
    expect(synthetic.map((r) => r.score)).toEqual([1, 0]);
  });
});

describe("sortRows", () => {
  it("sorts either way, with empty values last both times", () => {
    const rows = [{ n: 2 }, { n: null }, { n: 1 }, { n: 3 }];
    expect(sortRows(rows, (r) => r.n, "asc").map((r) => r.n)).toEqual([1, 2, 3, null]);
    expect(sortRows(rows, (r) => r.n, "desc").map((r) => r.n)).toEqual([3, 2, 1, null]);
  });
});
