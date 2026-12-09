import { detectCapabilities } from "@workbench/browser/capabilities";
import { contextUsedPct } from "@workbench/core/engine";
import {
  findModel,
  REGISTRY,
  toProfile,
  type Device,
  type Dtype,
  type ModelEntry,
} from "@workbench/core/models";
import { listDeviceProfiles } from "@workbench/db";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useState } from "react";
import { useRevalidator } from "react-router";
import referenceFile from "../../../../data/reference-runs/m01-bench.json";
import { benchAndSave, benchFirstToken, type SavedBench } from "~/bench";
import { BenchResults, type BenchRow } from "~/components/bench-results";
import { Panel } from "~/components/panel";
import { RunMatrix } from "~/components/run-matrix";
import { Worksheet, type WorksheetTask } from "~/components/worksheet";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getDb } from "~/database";
import { getForceWasm } from "~/force-wasm";
import { ReferenceFileSchema } from "~/reference-runs";
import type { Route } from "./+types/labs.01-first-model";

export const course = courseMeta("M01", "WASM vs WebGPU bench");

/** The run closest to the median: its timings and tokens go in the table. */
const medianRun = (bench: SavedBench) =>
  bench.runs.toSorted(
    (a, b) =>
      Math.abs(a.outputTokensPerSec - bench.medianTokensPerSec) -
      Math.abs(b.outputTokensPerSec - bench.medianTokensPerSec),
  )[0];

export async function clientLoader() {
  const db = await getDb();
  const saved = await listDeviceProfiles(db);
  const [latest] = saved.filter((p) => p.device === "webgpu");
  const facts = await detectCapabilities({ forcedWasm: getForceWasm() });
  const profile = toProfile({
    ...facts,
    bench: latest
      ? {
          model: latest.modelId,
          device: "webgpu",
          dtype: latest.dtype,
          tokensPerSec: latest.tokensPerSec,
        }
      : undefined,
  });
  const rows: BenchRow[] = saved.flatMap((p) => {
    const bench = p.bench as SavedBench;
    const run = medianRun(bench);
    if (!run) return [];
    return [
      {
        id: p.id,
        model: p.modelId,
        device: p.device,
        dtype: p.dtype,
        loadMs: bench.loadMs ?? 0,
        ttftMs: run.ttftMs,
        outputTokensPerSec: bench.medianTokensPerSec,
        prefillTokensPerSec: run.prefillTokensPerSec,
        inputTokens: run.inputTokens,
        outputTokens: run.outputTokens,
        outputChars: run.outputChars ?? 0,
        contextUsedPct: contextUsedPct(
          run.inputTokens,
          findModel(p.modelId)?.contextLength ?? 2048,
        ),
        downloadBytes: bench.downloadBytes ?? 0,
        traceId: p.traceId,
      },
    ];
  });
  return { profile, rows, reference: ReferenceFileSchema.parse(referenceFile).machines };
}

const TASKS: readonly WorksheetTask[] = [
  {
    change: "Qwen3-0.6B, q4: Force WASM on /setup, run; then WebGPU, run.",
    predict: "How many times faster is WebGPU?",
    record: "Record tokens/sec for both. Was the ratio what you expected?",
  },
  {
    change: "WebGPU: q4 vs q4f16 vs q8.",
    predict: "Which is fastest? Which is the biggest download?",
    record: "Record speed and size. Write one sentence on the trade-off.",
  },
  {
    change: "WASM with threads (pnpm dev) vs without (serve the build without COOP/COEP).",
    predict: "How much do threads matter?",
    record: "Record both. Note what crossOriginIsolated showed each time.",
  },
  {
    change: "Cold load (clear site data) vs warm load.",
    predict: "How long does each take?",
    record: "Record load time. Which part of the cold load was download vs compile?",
  },
  {
    change: "Compare the token columns for the WASM and WebGPU runs.",
    predict: "Will the token counts differ?",
    record:
      "They shouldn't: same model, same tokenizer. Explain why tokens belong to the model and prompt, not the device.",
  },
  {
    change: "Same bench on Qwen3-0.6B, then Granite 4.0 H 1B.",
    predict: "Same number of input tokens?",
    record:
      "Record input and output tokens, and characters. Different tokenizers and templates give different counts.",
  },
  {
    change: "Turn on the reference machines.",
    predict: "Where does your machine fall?",
    record: "Note your tier. Does it match the measured tier on /setup?",
  },
];

/** Stretch: time to first token over 10 runs, as one line. */
const runFirstToken = async (model: ModelEntry, device: Device, dtype: Dtype) => {
  const report = await benchFirstToken(model, { device, dtype });
  if (!report.ok) return report.error.message;
  const { min, median, max } = report.value;
  return `First token over 10 runs: min ${min.toFixed(0)} ms · median ${median.toFixed(0)} ms · max ${max.toFixed(0)} ms`;
};

/** Lab 01: WASM vs WebGPU bench. */
export default function Lab01({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const revalidator = useRevalidator();
  const [error, setError] = useState<string | null>(null);
  const { profile, rows, reference } = loaderData;

  const run = async (model: ModelEntry, device: Device, dtype: Dtype) => {
    setError(null);
    const outcome = await benchAndSave(model, { device, dtype }, profile);
    if (!outcome.ok) setError(outcome.error.message);
    await revalidator.revalidate();
  };

  // The same shape as data/reference-runs/m01-bench.json, so your machine can join the overlay.
  const exportRuns = () => {
    const machine = {
      machine: profile.browser ?? "My machine",
      tier: profile.recommendedTier,
      recorded: new Date().toISOString().slice(0, 10),
      runs: rows.map((r) => ({
        model: r.model,
        device: r.device,
        dtype: r.dtype,
        tokensPerSec: r.outputTokensPerSec,
        ttftMs: Math.round(r.ttftMs),
        loadMs: Math.round(r.loadMs),
      })),
    };
    const blob = new Blob([JSON.stringify(machine, null, 2)], { type: "application/json" });
    const link = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(blob),
      download: "m01-bench-my-machine.json",
    });
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Lab 01: WASM vs WebGPU bench</h1>
        <p className="text-muted-foreground">
          Device choice is something you measure, not something you assume.
        </p>
      </header>
      <Worksheet tasks={TASKS} />
      <div className="grid gap-6 md:grid-cols-2">
        <RunMatrix
          profile={profile}
          models={REGISTRY.filter((m) => m.task === "text-generation" && m.inPack)}
          run={run}
          runFirstToken={runFirstToken}
          badge={badge}
        />
        <Panel
          title="Environment"
          description="Check these before comparing numbers."
          badge={badge}
        >
          <dl className="grid grid-cols-2 gap-1 font-mono text-xs">
            <dt className="font-sans text-muted-foreground">crossOriginIsolated</dt>
            <dd data-testid="lab-isolated">{profile.wasm.threads ? "yes" : "no"}</dd>
            <dt className="font-sans text-muted-foreground">CPU threads</dt>
            <dd>{profile.wasm.hardwareConcurrency}</dd>
            <dt className="font-sans text-muted-foreground">Adapter</dt>
            <dd>
              {[profile.webgpu.vendor, profile.webgpu.architecture].filter(Boolean).join(" · ") ||
                "—"}
            </dd>
            <dt className="font-sans text-muted-foreground">Tier</dt>
            <dd data-testid="lab-tier">
              {profile.recommendedTier} ({profile.bench ? "measured" : "estimated"})
            </dd>
          </dl>
        </Panel>
      </div>
      {error ? <p className="text-destructive">{error}</p> : null}
      <BenchResults rows={rows} reference={reference} onExport={exportRuns} badge={badge} />
    </main>
  );
}
