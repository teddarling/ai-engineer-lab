import { Button } from "@workbench/ui/components/button";
import { useState, type ReactNode } from "react";
import { formatBytes } from "./model-pack-card";
import { Panel } from "./panel";

/** What's on disk (not in memory), with a way to take it off. */
export function DownloadedModelsPanel(props: {
  readonly rows: readonly {
    readonly key: string;
    readonly label: string;
    readonly bytes: number;
  }[];
  readonly usageBytes: number;
  readonly disabled: boolean;
  readonly onDelete: (key: string) => Promise<void>;
  readonly badge?: ReactNode;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <Panel
      title="On disk"
      description="Downloaded isn't loaded: these take disk, and only take memory while they're loaded."
      badge={props.badge}
    >
      <p className="font-mono text-xs" data-testid="disk-usage">
        This site uses {formatBytes(props.usageBytes)} of disk.
      </p>
      <ul className="space-y-1 text-xs">
        {props.rows.map((r) => (
          <li
            key={r.key}
            className="flex items-center justify-between gap-2"
            data-testid="disk-row"
          >
            <span>
              {r.label}{" "}
              <span className="font-mono text-muted-foreground">{formatBytes(r.bytes)}</span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={props.disabled}
              onClick={() => {
                if (asking !== r.key) return setAsking(r.key);
                setAsking(null);
                void props.onDelete(r.key);
              }}
              data-testid="disk-delete"
            >
              {asking === r.key ? "Delete: it'll need downloading again" : "Delete"}
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
