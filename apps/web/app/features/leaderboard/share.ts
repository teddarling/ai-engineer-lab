import { exportReferenceRuns, importReferenceRuns } from "@workbench/evals";
import { getDb } from "~/database";
import { GOLDEN_HASH } from "./cases";

/** Saves these runs as a reference file. Returns what to tell the learner. */
export const downloadRuns = async (
  runIds: readonly string[],
  meta: { readonly machine: string; readonly tier: string; readonly recorded: string },
): Promise<string> => {
  const result = await exportReferenceRuns(await getDb(), runIds, meta);
  if (!result.ok) return result.error;
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(result.file)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  const slug = meta.machine.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  link.download = `m04-${slug}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return `Exported ${result.file.runs.length} runs.`;
};

/** Reads an exported file. Returns what to tell the learner. */
export const importRuns = async (text: string): Promise<string> => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return "That file isn't JSON.";
  }
  const result = await importReferenceRuns(await getDb(), raw, GOLDEN_HASH);
  return result.ok ? `Imported ${result.imported} new runs.` : result.error;
};
