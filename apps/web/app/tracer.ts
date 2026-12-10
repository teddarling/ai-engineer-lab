import { createTracer, type Tracer } from "@workbench/tracing";
import { createDbSink } from "@workbench/tracing/db";
import { getDb } from "~/database";

let tracer: Tracer | undefined;

/** The tab's tracer. Every span goes to the database, where /traces reads it. */
export const getTracer = (): Tracer => {
  tracer ??= createTracer({
    sinks: [createDbSink(getDb)],
    onSinkError: (error) => console.warn("Couldn't save spans", error),
  });
  return tracer;
};
