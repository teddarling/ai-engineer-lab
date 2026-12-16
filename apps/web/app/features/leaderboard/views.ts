import {
  chooseRuntime,
  estimateCost,
  findModel,
  localCost,
  type CapabilityProfile,
  type Dtype,
  type LocalCostWeights,
  type ModelEntry,
  type ModelPrice,
} from "@workbench/core/models";
import type { BoardRow } from "@workbench/evals";
import type { LeaderboardRowView } from "~/components/leaderboard-table";
import { runVariant, variantLabel } from "../evals/variant";
import type { Job } from "./queue";
import type { LabSettings } from "./settings";

/** The weights a cell will load with these settings. */
export const dtypeFor = (
  model: ModelEntry,
  profile: CapabilityProfile,
  settings: LabSettings,
): Dtype =>
  settings.weights === "auto"
    ? chooseRuntime({ webgpu: profile.webgpu, forcedWasm: settings.device === "wasm" }, model).dtype
    : settings.weights;

/** The board's row for this exact job, from this machine or a reference one. */
export const rowFor = (
  rows: readonly BoardRow[],
  job: Job,
  source: "local" | "reference",
): BoardRow | undefined => {
  const variant = runVariant(job.strategy, { temperature: job.temperature, thinks: job.thinks });
  return rows.find(
    (r) =>
      r.source === source &&
      !r.otherDataset &&
      r.model === job.modelId &&
      r.device === job.device &&
      r.dtype === job.dtype &&
      r.variant === variant,
  );
};

/** A board row as the table shows it. */
export const toRowView = (
  row: BoardRow,
  price: ModelPrice | undefined,
  localWeights: LocalCostWeights,
): LeaderboardRowView => {
  const model = findModel(row.model);
  const reference = row.source === "reference";
  const where = [
    reference ? `${row.machine} (${row.tier})` : "this machine",
    row.device === "wasm" ? "WASM reference" : row.device,
    row.dtype,
  ];
  const thousand = {
    inputTokens: row.meanInputTokens * 1000,
    outputTokens: row.meanOutputTokens * 1000,
  };
  const bytes = model?.dtypes[row.dtype as Dtype] ?? null;
  return {
    id: row.id,
    label: `${model?.label ?? row.model} · ${variantLabel(row.variant)}`,
    where: where.join(" · "),
    reference,
    otherDataset: row.otherDataset,
    runs: `${row.cases} × ${row.repeats}`,
    passRate: row.passRate,
    flaky: row.flaky,
    seconds: row.medianMs / 1000,
    ttftMs: row.medianTtftMs,
    tokensPerSec: row.outputTokensPerSec,
    input: row.medianInputTokens,
    output: row.medianOutputTokens,
    reasoning: row.medianReasoningTokens,
    tokensPerPass: row.tokensPerPass,
    coldLoadMs: row.coldLoadMs,
    warmLoadMs: row.warmLoadMs,
    bytes,
    localCost: localCost(
      { secondsPerCase: row.medianMs / 1000, bytes, loadMs: row.warmLoadMs },
      localWeights,
    ),
    cost: price ? estimateCost(thousand, price).usd : null,
  };
};

/** "About 4 min left", and what that's based on. */
export const timeLeftText = (left: {
  readonly seconds: number;
  readonly unknown: number;
}): string | null => {
  const { seconds, unknown } = left;
  if (!seconds && !unknown) return null;
  const about = seconds < 90 ? `${Math.ceil(seconds)} s` : `${Math.ceil(seconds / 60)} min`;
  const known = seconds
    ? `About ${about} left, plus loading. Timed from your runs, or a reference machine's where you have none (yours may be slower).`
    : "";
  const rest = unknown
    ? `${unknown} job${unknown === 1 ? "" : "s"} can't be timed until it starts: there's no past run of it.`
    : "";
  return `${known} ${rest}`.trim();
};
