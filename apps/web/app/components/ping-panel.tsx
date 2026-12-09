import { Button } from "@workbench/ui/components/button";
import { useState, type ReactNode } from "react";
import { Panel } from "./panel";

/** Sends pings to the worker and shows the round-trip time. `ping` resolves to milliseconds. */
export function PingPanel({
  ping,
  badge,
}: {
  readonly ping: () => Promise<number>;
  readonly badge?: ReactNode;
}) {
  const [last, setLast] = useState<number | null>(null);
  const [average, setAverage] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const pingOnce = async () => setLast(await ping());
  const pingMany = async (n: number) => {
    setBusy(true);
    let total = 0;
    for (let i = 0; i < n; i++) total += await ping();
    setAverage(total / n);
    setBusy(false);
  };

  return (
    <Panel title="Ping" description="A round trip to the worker and back." badge={badge}>
      <div className="flex gap-2">
        <Button onClick={pingOnce} disabled={busy}>
          Ping
        </Button>
        <Button variant="outline" onClick={() => pingMany(100)} disabled={busy}>
          Send 100 pings
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-1 font-mono">
        <dt className="text-muted-foreground">Last</dt>
        <dd data-testid="ping-last">{last === null ? "—" : `${last.toFixed(2)} ms`}</dd>
        <dt className="text-muted-foreground">Average of 100</dt>
        <dd data-testid="ping-average">{average === null ? "—" : `${average.toFixed(2)} ms`}</dd>
      </dl>
    </Panel>
  );
}
