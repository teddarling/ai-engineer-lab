import { desc, eq, inArray, lt } from "drizzle-orm";
import type { DbResult, WorkbenchDb } from "./client.ts";
import { deviceProfiles, spans, traces } from "./schema/index.ts";

/** A row of the traces table. */
export type TraceRow = typeof traces.$inferSelect;
/** A row of the spans table. */
export type SpanRow = typeof spans.$inferSelect;
/** A row of the device_profiles table. */
export type DeviceProfileRow = typeof deviceProfiles.$inferSelect;

/**
 * Writes a batch of spans, and the trace rows they belong to, in one transaction.
 * Trace rows are upserted: a root span finishing updates its trace's duration and status.
 */
export const saveSpans = async (
  db: WorkbenchDb,
  batch: {
    readonly traces: readonly (typeof traces.$inferInsert)[];
    readonly spans: readonly (typeof spans.$inferInsert)[];
  },
): Promise<void> => {
  await db.orm.transaction(async (tx) => {
    for (const trace of batch.traces) {
      await tx
        .insert(traces)
        .values(trace)
        .onConflictDoUpdate({
          target: traces.id,
          set: { name: trace.name, durationMs: trace.durationMs, status: trace.status },
        });
    }
    if (batch.spans.length)
      await tx
        .insert(spans)
        .values([...batch.spans])
        .onConflictDoNothing();
  });
};

/** The newest traces, with every span of each, for the /traces list. */
export const listTraces = async (
  db: WorkbenchDb,
  limit = 50,
): Promise<readonly { readonly trace: TraceRow; readonly spans: readonly SpanRow[] }[]> => {
  const rows = await db.orm.select().from(traces).orderBy(desc(traces.startedAt)).limit(limit);
  if (!rows.length) return [];
  const all = await db.orm
    .select()
    .from(spans)
    .where(
      inArray(
        spans.traceId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((trace) => ({ trace, spans: all.filter((s) => s.traceId === trace.id) }));
};

/** One trace and its spans, in start order. */
export const loadTrace = async (
  db: WorkbenchDb,
  traceId: string,
): Promise<DbResult<{ readonly trace: TraceRow; readonly spans: readonly SpanRow[] }>> => {
  const [trace] = await db.orm.select().from(traces).where(eq(traces.id, traceId));
  if (!trace) return { ok: false, error: { code: "not_found", message: "No trace with that id." } };
  const rows = await db.orm
    .select()
    .from(spans)
    .where(eq(spans.traceId, traceId))
    .orderBy(spans.startMs);
  return { ok: true, value: { trace, spans: rows } };
};

/** Deletes traces (and their spans) that started before `before`. Returns how many. */
export const clearTracesBefore = async (db: WorkbenchDb, before: Date): Promise<number> => {
  const gone = await db.orm
    .delete(traces)
    .where(lt(traces.startedAt, before))
    .returning({ id: traces.id });
  return gone.length;
};

/** Saves one bench result for this device. */
export const saveDeviceProfile = async (
  db: WorkbenchDb,
  row: typeof deviceProfiles.$inferInsert,
): Promise<void> => {
  await db.orm.insert(deviceProfiles).values(row);
};

/** Every bench result, newest first. */
export const listDeviceProfiles = (db: WorkbenchDb): Promise<readonly DeviceProfileRow[]> =>
  db.orm.select().from(deviceProfiles).orderBy(desc(deviceProfiles.createdAt));
