import { CourseBadge } from "@workbench/ui/components/course-badge";
import { BadMessagePanel } from "~/components/bad-message-panel";
import { BusyPanel } from "~/components/busy-panel";
import { EnvironmentCard, type Environment } from "~/components/environment-card";
import { PingPanel } from "~/components/ping-panel";
import { SqlPanel } from "~/components/sql-panel";
import { Worksheet, type WorksheetTask } from "~/components/worksheet";
import { courseMeta } from "~/course-meta";
import { getDb } from "~/database";
import { getInferenceClient } from "~/inference-client";
import { useCourseMode } from "~/course-mode";
import type { Route } from "./+types/labs.00-setup";

export const course = courseMeta("M00", "Environment");

const toMb = (bytes = 0) => Math.round(bytes / 1_000_000);

/**
 * Runs in the browser only, after the page loads. `navigator` and
 * `crossOriginIsolated` don't exist at build time, so this is the place to read them.
 */
export async function clientLoader(): Promise<Environment> {
  const estimate = await navigator.storage?.estimate?.();
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } })
    .userAgentData?.brands;
  return {
    crossOriginIsolated,
    webgpu: "gpu" in navigator,
    storage: estimate ? { usageMb: toMb(estimate.usage), quotaMb: toMb(estimate.quota) } : null,
    isChrome: brands?.some((b) => b.brand === "Google Chrome") ?? false,
  };
}

/** Lab 00 worksheet. */
const TASKS: readonly WorksheetTask[] = [
  {
    change: "Block the main thread for 2 s, then the worker for 2 s.",
    predict: "Which one freezes the spinner?",
    record: "Note the longest frame gap for each. That gap is why every model runs in a worker.",
  },
  {
    change: "Send 100 pings.",
    predict: "What's the average round trip, in ms?",
    record: "Write it down. It's the cost of the boundary: tiny next to a model call.",
  },
  {
    change: "Send the bad message.",
    predict: "A crash, silence, or an error event?",
    record: "Find the Zod issue path in the reply.",
  },
  {
    change: "Insert a row into app_meta, then reload the page.",
    predict: "Is the row still there?",
    record: "Find it in DevTools → Application → IndexedDB.",
  },
  {
    change: "Turn on Course mode.",
    predict: "How many badges, and which module?",
    record: "Note them. The list grows every module.",
  },
  {
    change: "Run select '[1,0]'::vector <=> '[0,1]'::vector",
    predict: "What number comes back?",
    record: "The cosine distance of perpendicular vectors is 1. You'll use this in Module 06.",
  },
];

/** Round trip to the worker, in milliseconds. */
const ping = async (): Promise<number> => {
  const start = performance.now();
  await getInferenceClient().request({ type: "ping" });
  return performance.now() - start;
};

/** Posts a message the protocol doesn't allow ("pnig"), and waits for the worker's answer. */
const sendBadMessage = (): Promise<unknown> =>
  new Promise((resolve) => {
    const client = getInferenceClient();
    const stop = client.onEvent((event) => {
      if (event.type !== "error") return;
      stop();
      console.info("Worker replied with an error event:", event);
      resolve(event);
    });
    client.postRaw({ type: "pnig", requestId: "bad-1" });
  });

/** Keeps the main thread busy, the way a model call would if it ran here. */
const blockMainThread = (ms: number): void => {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Spin.
  }
};

const blockWorker = async (ms: number): Promise<void> => {
  await getInferenceClient().request({ type: "block", ms });
};

/** Runs SQL against the tab's own Postgres. */
const runSql = async (sql: string) => (await getDb()).sql(sql);

/** Lab 00: Hello, worker. Each lesson in Module 00 adds a panel here. */
export default function Lab00({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Lab 00: Hello, worker</h1>
        <p className="text-muted-foreground">
          Check that your setup works, and get a first feel for the boundary every model call will
          cross.
        </p>
      </header>
      <Worksheet tasks={TASKS} />
      <div className="grid gap-6 md:grid-cols-2">
        <EnvironmentCard env={loaderData} badge={badge} />
        <PingPanel ping={ping} badge={badge} />
        <BadMessagePanel send={sendBadMessage} badge={badge} />
        <BusyPanel blockMain={blockMainThread} blockWorker={blockWorker} badge={badge} />
        <SqlPanel run={runSql} badge={badge} />
      </div>
    </main>
  );
}
