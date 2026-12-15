import type { WorkbenchDb } from "@workbench/db";
import { importReferenceRuns, ReferenceFileSchema } from "@workbench/evals";

/** data/reference-runs/m04-*.json: one file per machine, loaded only by the lab that shows them. */
const FILES = import.meta.glob<unknown>("../../../../../data/reference-runs/m04-*.json", {
  import: "default",
});

/** What importing the bundled reference runs found. */
export interface ReferenceImport {
  readonly unrecorded: readonly { readonly machine: string; readonly note: string }[];
  readonly problems: readonly string[];
}

let importing: Promise<ReferenceImport> | undefined;

const importAll = async (db: WorkbenchDb, datasetHash: string): Promise<ReferenceImport> => {
  const unrecorded: { machine: string; note: string }[] = [];
  const problems: string[] = [];
  for (const load of Object.values(FILES)) {
    const raw = await load();
    const result = await importReferenceRuns(db, raw, datasetHash);
    const file = ReferenceFileSchema.safeParse(raw);
    const machine = file.success ? file.data.machine : "A reference file";
    if (!result.ok) problems.push(`${machine}: ${result.error}`);
    else if (file.success && file.data.runs.length === 0)
      unrecorded.push({ machine, note: file.data.note ?? "Not recorded yet." });
  }
  return { unrecorded, problems };
};

/** Once per tab: two imports at the same time would both insert the same runs. */
export const importBundledRuns = (
  db: WorkbenchDb,
  datasetHash: string,
): Promise<ReferenceImport> => {
  importing ??= importAll(db, datasetHash).catch((error: unknown) => {
    importing = undefined;
    throw error;
  });
  return importing;
};
