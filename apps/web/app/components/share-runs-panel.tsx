import { Button } from "@workbench/ui/components/button";
import { useState, type ReactNode } from "react";
import { Panel } from "./panel";

/** Export this machine's rows in the reference format, or import someone else's. */
export function ShareRunsPanel(props: {
  readonly onExport: (machine: string) => Promise<string>;
  readonly onImport: (text: string) => Promise<string>;
  /** Reference machines that nobody has recorded yet. */
  readonly unrecorded: readonly { readonly machine: string; readonly note: string }[];
  readonly problems: readonly string[];
  readonly badge?: ReactNode;
}) {
  const [machine, setMachine] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Panel
      title="Share runs"
      description="The same format as data/reference-runs/. Runs on another version of the briefs are refused."
      badge={props.badge}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="min-w-0 flex-1 rounded-md border px-2 py-1"
          placeholder="Your machine, e.g. RTX 4070, 12 GB"
          value={machine}
          onChange={(e) => setMachine(e.target.value)}
          aria-label="Your machine"
          data-testid="export-machine"
        />
        <Button
          variant="outline"
          disabled={!machine.trim()}
          onClick={async () => setSaid(await props.onExport(machine.trim()))}
          data-testid="export-runs"
        >
          Export your runs
        </Button>
      </div>
      <label className="block text-xs text-muted-foreground">
        Import someone's export{" "}
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const input = e.currentTarget;
            const file = input.files?.[0];
            if (!file) return;
            setSaid(await props.onImport(await file.text()));
            input.value = ""; // so the same file can be picked again
          }}
          data-testid="import-runs"
        />
      </label>
      {said ? (
        <p className="font-mono text-xs" data-testid="share-status">
          {said}
        </p>
      ) : null}
      {props.problems.map((p) => (
        <p key={p} className="text-xs text-destructive" data-testid="reference-problem">
          {p}
        </p>
      ))}
      {props.unrecorded.map((m) => (
        <p key={m.machine} className="text-xs text-muted-foreground" data-testid="unrecorded">
          {m.machine}: {m.note}
        </p>
      ))}
    </Panel>
  );
}
