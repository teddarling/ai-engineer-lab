import { detectCapabilities } from "@workbench/browser/capabilities";
import { deleteCachedWeights, listCachedWeights } from "@workbench/browser/inference";
import {
  DEFAULT_LOCAL_WEIGHTS,
  findModel,
  latestTrials,
  ModelPriceFileSchema,
  recommendModels,
  REGISTRY,
  toProfile,
  weightsKey,
  type Dtype,
} from "@workbench/core/models";
import { listDeviceProfiles, listEvalResults, listEvalRuns } from "@workbench/db";
import { EVERY_SCORER, leaderboard, type BoardEntry } from "@workbench/evals";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useMemo, useState } from "react";
import { useRevalidator } from "react-router";
import priceFile from "../../../../data/model-prices.json";
import { tierBench } from "~/bench";
import { DownloadedModelsPanel } from "~/components/downloaded-models-panel";
import {
  DEFAULT_SORT,
  inOrder,
  LeaderboardTable,
  type BoardSort,
} from "~/components/leaderboard-table";
import { LoadedModelsPanel } from "~/components/loaded-models-panel";
import { ModelStrategyMatrix, type MatrixRowView } from "~/components/model-strategy-matrix";
import { QualitySpeedChart } from "~/components/quality-speed-chart";
import { QueuePanel } from "~/components/queue-panel";
import { whyDisabled } from "~/components/run-matrix";
import { ShareRunsPanel } from "~/components/share-runs-panel";
import { Worksheet } from "~/components/worksheet";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getDb } from "~/database";
import { disposeTextEngine } from "~/engines";
import { scriptPlanJson } from "~/evals/script-plan-json";
import type { Strategy } from "~/features/draft/strategies";
import { runVariant, thinksInRun, variantLabel } from "~/features/evals/variant";
import { casesFor, GOLDEN_HASH } from "~/features/leaderboard/cases";
import { jobKey, secondsLeft, type Job } from "~/features/leaderboard/queue";
import { LocalWeightsBar } from "~/features/leaderboard/local-weights";
import { importBundledRuns } from "~/features/leaderboard/reference-data";
import { SCRIPTED_DEVICE } from "~/features/leaderboard/run-job";
import { Field, SettingsBar, type LabSettings } from "~/features/leaderboard/settings";
import { downloadRuns, importRuns } from "~/features/leaderboard/share";
import { TASKS } from "~/features/leaderboard/tasks";
import { useMemoryDemo } from "~/features/leaderboard/useMemoryDemo";
import { useQueue } from "~/features/leaderboard/useQueue";
import { dtypeFor, rowFor, timeLeftText, toRowView } from "~/features/leaderboard/views";
import { getForceWasm } from "~/force-wasm";
import type { Route } from "./+types/labs.04-model-ladder";

export const course = courseMeta("M04", "Your machine's leaderboard");

const MODELS = REGISTRY.filter((m) => m.task === "text-generation");
/** The three levers from Module 03. /evals has the other two, and their runs show up here too. */
const COLUMNS: readonly Strategy[] = ["v2", "repair", "constrained"];
const PRICES = ModelPriceFileSchema.parse(priceFile).prices;
const SCORERS = ["schemaValid", "durationWithin", EVERY_SCORER];

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // `?engine=scripted` swaps in a scripted engine: the smoke test runs with no model.
  const scripted = new URL(request.url).searchParams.get("engine") === "scripted";
  const db = await getDb();
  const references = await importBundledRuns(db, GOLDEN_HASH);
  const [saved, allRuns, facts, cached] = await Promise.all([
    listDeviceProfiles(db),
    listEvalRuns(db),
    detectCapabilities({ forcedWasm: getForceWasm() }),
    listCachedWeights(REGISTRY),
  ]);
  const runs = allRuns.filter(
    (r) => r.name === scriptPlanJson.name && (scripted || r.device !== SCRIPTED_DEVICE),
  );
  const entries: BoardEntry[] = await Promise.all(
    runs
      .filter((r) => r.status === "done")
      .map(async (run) => ({ run, results: await listEvalResults(db, run.id) })),
  );
  return {
    scripted,
    references,
    entries,
    unfinished: runs.filter((r) => r.status !== "done").length,
    profile: toProfile({ ...facts, bench: tierBench(saved) }),
    known: { cached, trials: latestTrials(saved) },
  };
}

/** Lab 04: your machine's leaderboard. */
export default function Lab04({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const revalidator = useRevalidator();
  const { scripted, references, entries, unfinished, profile, known } = loaderData;

  const [settings, setSettings] = useState<LabSettings>({
    cases: "smoke",
    repeats: 3,
    temperature: 0,
    device: profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm",
    weights: "auto",
    thinking: false,
  });
  const [scorer, setScorer] = useState("schemaValid");
  const [priceId, setPriceId] = useState("");
  const [localWeights, setLocalWeights] = useState(DEFAULT_LOCAL_WEIGHTS);
  const [sort, setSort] = useState<BoardSort>(DEFAULT_SORT);
  const [pair, setPair] = useState<{ a: string | null; b: string | null }>({ a: null, b: null });

  const memory = useMemoryDemo(profile, known);
  const queue = useQueue({
    scripted,
    tier: profile.recommendedTier,
    onJobEnd: () => revalidator.revalidate(),
  });

  const boards = useMemo(() => {
    const boardOn = (cases: Job["cases"]) =>
      leaderboard(entries, {
        caseIds: casesFor(cases).map((c) => c.id),
        scorer,
        datasetHash: GOLDEN_HASH,
      });
    return { smoke: boardOn("smoke"), all: boardOn("all") };
  }, [entries, scorer]);
  const board = boards[settings.cases];

  const price = PRICES.find((p) => p.id === priceId);
  const views = board.map((r) => toRowView(r, price, localWeights));
  const ordered = inOrder(views, !price && sort.id === "cost" ? DEFAULT_SORT : sort);
  const dots = ordered.flatMap((r, i) => (r.otherDataset ? [] : [{ ...r, n: i + 1 }]));
  const { a, b } = pair;
  const compareTo =
    a && b && [a, b].every((id) => board.some((r) => r.id === id))
      ? `/evals/compare?${new URLSearchParams({ a, b, cases: settings.cases, scorer })}`
      : null;

  const fits = recommendModels(profile, REGISTRY, known);
  const matrix: MatrixRowView[] = MODELS.map((model) => {
    const { device } = settings;
    const dtype = dtypeFor(model, profile, settings);
    const fit = fits.find((f) => f.model.id === model.id);
    const bytes = model.dtypes[dtype];
    const onDisk = known.cached.has(weightsKey(model.id, dtype));
    const advice =
      fit?.fit === "too-big"
        ? `Preflight says too big: ${fit.reasons[0]} You can still try.`
        : fit?.fit === "slow"
          ? (fit.reasons[0] ?? null)
          : null;
    return {
      id: model.id,
      label: model.label,
      detail: bytes
        ? `${dtype} · ${(bytes / 1e9).toFixed(2)} GB${onDisk ? " · on disk" : ""}${model.optIn ? " · opt-in" : ""}`
        : "",
      advice: device === "webgpu" ? advice : null,
      unavailable: scripted ? null : whyDisabled(profile, model, device, dtype),
      cells: COLUMNS.map((strategy) => {
        const job: Job = {
          modelId: model.id,
          device: scripted ? "wasm" : device,
          dtype,
          strategy,
          thinks: thinksInRun(model, strategy, settings.thinking),
          temperature: settings.temperature,
          repeats: settings.repeats,
          cases: settings.cases,
          total: casesFor(settings.cases).length * settings.repeats,
        };
        const item = queue.items.find((i) => i.key === jobKey(job));
        const last = rowFor(board, job, "local");
        return {
          strategy,
          state: item?.status === "queued" || item?.status === "running" ? item.status : null,
          last: last ? `${Math.round(last.passRate * 100)}% · run again` : null,
          onToggle: () => queue.toggle(job),
        };
      }),
    };
  });

  const waiting = queue.items.filter((i) => i.status === "queued");
  const downloads = new Map<string, { label: string; bytes: number }>();
  if (!scripted) {
    for (const { job } of waiting) {
      const key = weightsKey(job.modelId, job.dtype);
      const model = findModel(job.modelId);
      const bytes = model?.dtypes[job.dtype];
      if (model && bytes && !known.cached.has(key))
        downloads.set(key, { label: `${model.label} ${job.dtype}`, bytes });
    }
  }
  const left = secondsLeft(queue.items, (job) => {
    const past =
      rowFor(boards[job.cases], job, "local") ?? rowFor(boards[job.cases], job, "reference");
    return past ? past.meanMs / 1000 : null;
  });

  const onDisk = [...known.cached].map((key) => {
    const [id = "", dtype] = key.split("|") as [string, Dtype];
    const model = findModel(id);
    return { key, label: `${model?.label ?? id} · ${dtype}`, bytes: model?.dtypes[dtype] ?? 0 };
  });

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          Lab 04: Your machine's leaderboard
        </h1>
        <p className="text-muted-foreground">
          One task, every model this machine can run: measure quality, tokens, speed, and load time,
          then decide what stays loaded and what loads as needed.
          {scripted ? " (Scripted engine: no model.)" : ""}
        </p>
      </header>

      <ModelStrategyMatrix
        strategies={COLUMNS.map(variantLabel)}
        rows={matrix}
        disabled={queue.running}
        controls={
          <SettingsBar
            settings={settings}
            onChange={setSettings}
            disabled={queue.running}
            counts={{ smoke: casesFor("smoke").length, all: casesFor("all").length }}
          />
        }
        badge={badge}
      />
      <QueuePanel
        rows={queue.items.map(({ key, job, status, done, error }) => ({
          key,
          label: `${findModel(job.modelId)?.label ?? job.modelId} ${job.dtype} · ${variantLabel(
            runVariant(job.strategy, { temperature: job.temperature, thinks: job.thinks }),
          )} · ${job.cases} ×${job.repeats}`,
          status,
          progress: done ? `${done}/${job.total}` : "",
          ...(error ? { error } : {}),
        }))}
        waiting={waiting.length}
        running={queue.running}
        stopping={queue.stopping}
        blocked={memory.busy !== null}
        note={queue.note}
        timeLeft={timeLeftText(left)}
        downloads={[...downloads.values()]}
        onStart={() => void queue.start()}
        onStop={queue.stop}
        onClear={queue.clear}
        badge={badge}
      />

      <LeaderboardTable
        rows={ordered}
        sort={sort}
        onSort={setSort}
        costAsOf={price?.asOf ?? null}
        pair={pair}
        onPick={(side, id) => setPair((p) => ({ ...p, [side]: id }))}
        compareTo={queue.running ? null : compareTo}
        controls={
          <div className="space-y-2">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Score by">
                <select
                  className="rounded-md border px-2 py-1"
                  value={scorer}
                  onChange={(e) => setScorer(e.target.value)}
                  data-testid="board-scorer"
                >
                  {SCORERS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Estimated hosted cost">
                <select
                  className="rounded-md border px-2 py-1"
                  value={priceId}
                  onChange={(e) => setPriceId(e.target.value)}
                  data-testid="board-price"
                >
                  <option value="">off</option>
                  {PRICES.map((p) => (
                    <option key={p.id} value={p.id}>
                      at {p.label}'s price
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <LocalWeightsBar weights={localWeights} onChange={setLocalWeights} />
            <p className="text-xs text-muted-foreground">
              {settings.cases === "smoke" ? "The smoke subset" : "Every golden brief"}. A case
              passes only if every repeat did. Compare tokens per pass, not raw tokens, across model
              families.
              {unfinished
                ? ` ${unfinished} unfinished or failed run${unfinished === 1 ? " isn't" : "s aren't"} shown.`
                : ""}
            </p>
            {price ? (
              <p className="text-xs text-muted-foreground" data-testid="cost-caveat">
                An estimate, not a quote: these token counts times a price copied on {price.asOf}.
                Another model's tokenizer would count differently. Running locally costs no money,
                but it costs time, memory, and battery. {price.note}
              </p>
            ) : null}
          </div>
        }
        badge={badge}
      />
      <QualitySpeedChart dots={dots} badge={badge} />

      <div className="grid gap-6 md:grid-cols-2">
        <ShareRunsPanel
          unrecorded={references.unrecorded}
          problems={references.problems}
          onExport={(machine) => {
            const ids = [...boards.smoke, ...boards.all]
              .filter((r) => r.source === "local" && !r.otherDataset)
              .map((r) => r.id);
            return downloadRuns([...new Set(ids)], {
              machine,
              tier: profile.recommendedTier,
              recorded: [new Date().toISOString().slice(0, 10), profile.browser]
                .filter(Boolean)
                .join(", "),
            });
          }}
          onImport={async (text) => {
            const said = await importRuns(text);
            await revalidator.revalidate();
            return said;
          }}
          badge={badge}
        />
        <DownloadedModelsPanel
          rows={onDisk}
          usageBytes={profile.storage.usageBytes}
          disabled={queue.running || memory.busy !== null}
          onDelete={async (key) => {
            const [id = "", dtype] = key.split("|") as [string, Dtype];
            await disposeTextEngine(); // it may be the one that's loaded
            await deleteCachedWeights(id, dtype);
            await revalidator.revalidate();
          }}
          badge={badge}
        />
      </div>

      <LoadedModelsPanel
        rows={memory.rows}
        onLeak={() => void memory.leak()}
        onSwitch={() => void memory.switchModel()}
        onRefresh={() => void memory.refresh()}
        busy={queue.running ? "The queue is using the GPU." : memory.busy}
        badge={badge}
      />
      <p className="text-xs text-muted-foreground">
        Leaked models stay until the worker goes away: reload the page to start a fresh one.
      </p>
      {memory.said ? (
        <p className="font-mono text-xs" data-testid="switch-said">
          {memory.said}
        </p>
      ) : null}
      <Worksheet tasks={TASKS} />
    </main>
  );
}
