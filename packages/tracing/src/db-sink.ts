import { saveSpans, type WorkbenchDb } from "@workbench/db";
import type { Sink } from "./tracer.ts";

/**
 * Writes spans to the tab's database: one transaction per batch, not one insert per
 * span. A root span (no parent) also writes its trace row.
 */
export const createDbSink =
  (db: WorkbenchDb | (() => Promise<WorkbenchDb>)): Sink =>
  async (batch) => {
    const target = typeof db === "function" ? await db() : db;
    const roots = batch.filter((s) => !s.parentId);
    await saveSpans(target, {
      traces: roots.map((root) => ({
        id: root.traceId,
        name: root.name,
        startedAt: new Date(root.startMs),
        durationMs: (root.endMs ?? root.startMs) - root.startMs,
        status: root.status,
      })),
      spans: batch.map((s) => ({
        id: s.spanId,
        traceId: s.traceId,
        parentId: s.parentId ?? null,
        name: s.name,
        kind: s.kind,
        startMs: s.startMs,
        endMs: s.endMs ?? null,
        status: s.status,
        attrs: s.attrs,
        input: s.input ?? null,
        output: s.output ?? null,
        error: s.error ?? null,
      })),
    });
  };
