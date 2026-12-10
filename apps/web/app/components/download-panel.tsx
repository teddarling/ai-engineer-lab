import { Button } from "@workbench/ui/components/button";
import { Progress } from "@workbench/ui/components/progress";
import { useState, type ReactNode } from "react";
import { formatBytes, type PackItem } from "./model-pack-card";
import { Panel } from "./panel";

/** What a download returns: how long it took, or why it failed (or was refused). */
export type DownloadOutcome =
  | { readonly ok: true; readonly value: { readonly loadMs: number } }
  | { readonly ok: false; readonly error: { readonly message: string } };

/** Downloads one model, with its size shown first and a progress bar while it runs. */
export function DownloadPanel(props: {
  readonly items: readonly PackItem[];
  /** Says whether there's room, before anything downloads. */
  readonly preflight: (item: PackItem) => { readonly ok: boolean; readonly reason?: string };
  readonly download: (
    item: PackItem,
    onProgress: (loaded: number, total: number) => void,
  ) => Promise<DownloadOutcome>;
  readonly badge?: ReactNode;
}) {
  const [selected, setSelected] = useState(props.items[0]?.id ?? "");
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<DownloadOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const item = props.items.find((i) => i.id === selected);
  const check = item ? props.preflight(item) : { ok: false };

  const start = async () => {
    if (!item) return;
    setBusy(true);
    setOutcome(null);
    setProgress({ loaded: 0, total: item.bytes });
    setOutcome(await props.download(item, (loaded, total) => setProgress({ loaded, total })));
    setBusy(false);
  };
  const pct = progress && progress.total > 0 ? (progress.loaded / progress.total) * 100 : 0;

  return (
    <Panel
      title="Download a model"
      description="The size first, every time. The browser caches it, so the second load is fast."
      badge={props.badge}
    >
      <select
        className="w-full rounded-md border bg-background px-2 py-1.5"
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        aria-label="Model"
        data-testid="download-model"
      >
        {props.items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.label} · {i.dtype} · {formatBytes(i.bytes)}
          </option>
        ))}
      </select>
      {check.ok ? null : (
        <p className="text-destructive" data-testid="preflight-reason">
          {check.reason}
        </p>
      )}
      <Button onClick={start} disabled={busy || !check.ok} data-testid="download">
        {busy ? "Downloading…" : `Download ${item ? formatBytes(item.bytes) : ""}`}
      </Button>
      {progress ? (
        <div className="space-y-1">
          <Progress value={pct} />
          <p className="font-mono text-xs text-muted-foreground" data-testid="download-progress">
            {formatBytes(progress.loaded)} / {formatBytes(progress.total)} ({pct.toFixed(0)}%)
          </p>
        </div>
      ) : null}
      {outcome ? (
        <p data-testid="download-result" className={outcome.ok ? "" : "text-destructive"}>
          {outcome.ok
            ? `Ready in ${(outcome.value.loadMs / 1000).toFixed(1)} s.`
            : outcome.error.message}
        </p>
      ) : null}
    </Panel>
  );
}
