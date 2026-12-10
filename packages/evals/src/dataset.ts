import { upsertDataset, type DbResult, type WorkbenchDb } from "@workbench/db";
import { DatasetFileSchema, type DatasetFile } from "./schemas.ts";

/** "briefs-golden@1": a dataset's name and version, so runs on different versions never mix. */
export const datasetId = (file: Pick<DatasetFile, "name" | "version">): string =>
  `${file.name}@${file.version}`;

/**
 * Parses a dataset file. A bad file is expected (people edit these by hand), so it
 * comes back as `{ ok: false }` with the reason, never as an exception. Duplicate case
 * ids are rejected: a review links to a case id, so ids must be unique.
 */
export const loadDataset = (raw: unknown): DbResult<DatasetFile> => {
  const parsed = DatasetFileSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: { code: "invalid_dataset", message: parsed.error.message } };
  }
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const { id } of parsed.data.cases) {
    if (seen.has(id)) dupes.add(id);
    seen.add(id);
  }
  if (dupes.size) {
    return {
      ok: false,
      error: {
        code: "duplicate_ids",
        message: `Case ids must be unique. Repeated: ${[...dupes].join(", ")}.`,
      },
    };
  }
  return { ok: true, value: parsed.data };
};

/** Writes a dataset and its cases to eval_datasets and eval_cases. Safe to call every page load. */
export const seedDataset = async (db: WorkbenchDb, file: DatasetFile): Promise<string> => {
  const id = datasetId(file);
  await upsertDataset(
    db,
    { id, name: file.name, version: file.version },
    file.cases.map((c) => ({
      datasetId: id,
      caseId: c.id,
      input: c.input,
      tags: c.tags,
      notes: c.notes ?? null,
    })),
  );
  return id;
};
