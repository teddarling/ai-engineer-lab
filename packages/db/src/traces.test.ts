import { describe, expect, it } from "vitest";
import { clearTracesBefore, createMemoryDb, listTraces, loadTrace, saveSpans } from "./index.ts";

const span = (id: string, parentId: string | null) => ({
  id,
  traceId: "t1",
  parentId,
  name: id,
  kind: "app",
  startMs: 1,
  endMs: 2,
  status: "ok",
  attrs: {},
});

describe("trace storage", () => {
  it("saves spans with their trace, and upserts the trace when the root ends", async () => {
    const db = await createMemoryDb();
    const startedAt = new Date("2026-12-01T00:00:00Z");
    await saveSpans(db, {
      traces: [{ id: "t1", name: "child", startedAt, status: "ok" }],
      spans: [span("child", "root")],
    });
    await saveSpans(db, {
      traces: [{ id: "t1", name: "root", startedAt, durationMs: 9, status: "error" }],
      spans: [span("root", null)],
    });
    const loaded = await loadTrace(db, "t1");
    expect(loaded.ok && loaded.value.trace).toMatchObject({ name: "root", durationMs: 9 });
    expect(loaded.ok && loaded.value.spans.map((s) => s.id).toSorted()).toEqual(["child", "root"]);
    expect((await listTraces(db))[0]?.spans).toHaveLength(2);

    expect(await clearTracesBefore(db, new Date("2026-12-02T00:00:00Z"))).toBe(1);
    expect(await listTraces(db)).toEqual([]);
  });
});
