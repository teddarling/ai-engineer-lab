import { datasetHash } from "@workbench/evals";
import { scriptPlanJson } from "~/evals/script-plan-json";
import type { Job } from "./queue";

const { dataset } = scriptPlanJson;
const SMOKE = dataset.cases.filter((c) => c.tags.includes("smoke"));

/** The briefs a run or a view covers: the five-case smoke subset, or all of them. */
export const casesFor = (cases: Job["cases"]) => (cases === "smoke" ? SMOKE : dataset.cases);

/** Runs on any other version of the briefs aren't comparable. */
export const GOLDEN_HASH = datasetHash(dataset);
