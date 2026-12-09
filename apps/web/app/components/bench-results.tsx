import { Button } from "@workbench/ui/components/button";
import { Switch } from "@workbench/ui/components/switch";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { ReferenceMachine } from "~/reference-runs";
import { formatBytes } from "./model-pack-card";
import { Panel } from "./panel";

/** One of the learner's runs, as the table shows it. */
export interface BenchRow {
  readonly id: string;
  readonly model: string;
  readonly device: string;
  readonly dtype: string;
  readonly loadMs: number;
  readonly ttftMs: number;
  readonly outputTokensPerSec: number;
  readonly prefillTokensPerSec: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly outputChars: number;
  readonly contextUsedPct: number;
  readonly downloadBytes: number;
  readonly traceId: string | null;
}

const short = (id: string) =>
  id
    .split("/")
    .at(-1)
    ?.replace(/-ONNX$/, "") ?? id;

/** Every bench run on this device (from device_profiles), with the reference machines on demand. */
export function BenchResults(props: {
  readonly rows: readonly BenchRow[];
  readonly reference: readonly ReferenceMachine[];
  /** Stretch: download your runs in the reference file's format. */
  readonly onExport?: () => void;
  readonly badge?: ReactNode;
}) {
  const [overlay, setOverlay] = useState(false);
  const cell = "py-1.5 pr-3 text-right";
  return (
    <Panel
      title="Results"
      description="Your runs, saved to device_profiles. Each links to its trace."
      badge={props.badge}
    >
      <div className="overflow-x-auto">
        <table className="w-full font-mono text-xs" data-testid="bench-results">
          <thead className="text-left font-sans text-muted-foreground">
            <tr>
              {[
                "Model",
                "Device",
                "Dtype",
                "Load",
                "TTFT",
                "Out tok/s",
                "Prefill tok/s",
                "In",
                "Out",
                "Total",
                "Chars",
                "Context",
                "Download",
                "",
              ].map((h) => (
                <th key={h} className="py-1.5 pr-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {props.rows.map((r) => (
              <tr key={r.id} data-testid="bench-row">
                <td className="py-1.5 pr-3">{short(r.model)}</td>
                <td className="py-1.5 pr-3">{r.device}</td>
                <td className="py-1.5 pr-3">{r.dtype}</td>
                <td className={cell}>{(r.loadMs / 1000).toFixed(1)} s</td>
                <td className={cell}>{Math.round(r.ttftMs)} ms</td>
                <td className={cell}>{r.outputTokensPerSec.toFixed(1)}</td>
                <td className={cell}>{r.prefillTokensPerSec.toFixed(0)}</td>
                <td className={cell}>{r.inputTokens}</td>
                <td className={cell}>{r.outputTokens}</td>
                <td className={cell}>{r.inputTokens + r.outputTokens}</td>
                <td className={cell}>{r.outputChars}</td>
                <td className={cell}>{r.contextUsedPct.toFixed(2)}%</td>
                <td className={cell}>{formatBytes(r.downloadBytes)}</td>
                <td className="py-1.5 font-sans">
                  {r.traceId ? (
                    <Link className="underline underline-offset-4" to={`/traces/${r.traceId}`}>
                      trace
                    </Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {props.rows.length === 0 ? (
          <p className="py-2 text-muted-foreground">No runs yet.</p>
        ) : null}
      </div>
      {props.onExport ? (
        <Button variant="outline" size="sm" onClick={props.onExport} data-testid="export-runs">
          Export runs as JSON
        </Button>
      ) : null}
      <label className="flex items-center gap-2">
        <Switch checked={overlay} onCheckedChange={setOverlay} data-testid="reference-toggle" />
        Show the reference machines
      </label>
      {overlay ? (
        <table className="w-full font-mono text-xs" data-testid="reference-runs">
          <thead className="text-left font-sans text-muted-foreground">
            <tr>
              {["Machine", "Tier", "Model", "Device", "Dtype", "TTFT", "Out tok/s"].map((h) => (
                <th key={h} className="py-1.5 pr-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {props.reference.flatMap((m) =>
              m.runs.length === 0
                ? [
                    <tr key={m.machine}>
                      <td className="py-1.5 pr-3 font-sans">{m.machine}</td>
                      <td className="py-1.5 pr-3">{m.tier}</td>
                      <td className="py-1.5 pr-3 font-sans text-muted-foreground" colSpan={5}>
                        {m.note ?? "Not recorded yet."}
                      </td>
                    </tr>,
                  ]
                : m.runs.map((r) => (
                    <tr key={`${m.machine}-${r.model}-${r.device}-${r.dtype}`}>
                      <td className="py-1.5 pr-3 font-sans">{m.machine}</td>
                      <td className="py-1.5 pr-3">{m.tier}</td>
                      <td className="py-1.5 pr-3">{short(r.model)}</td>
                      <td className="py-1.5 pr-3">{r.device}</td>
                      <td className="py-1.5 pr-3">{r.dtype}</td>
                      <td className={cell}>{Math.round(r.ttftMs)} ms</td>
                      <td className={cell}>{r.tokensPerSec.toFixed(1)}</td>
                    </tr>
                  )),
            )}
          </tbody>
        </table>
      ) : null}
    </Panel>
  );
}
