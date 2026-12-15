import { Button } from "@workbench/ui/components/button";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Panel } from "./panel";

const STYLE = {
  ok: "border-green-500 bg-green-50",
  warn: "border-amber-400 bg-amber-50",
  block: "border-red-400 bg-red-50",
} as const;

/** Before a big download: go, go with a warning, or don't, with the reasons. And a trial load. */
export function PreflightPanel(props: {
  readonly model: string | null;
  readonly status: "ok" | "warn" | "block" | null;
  readonly reasons: readonly string[];
  readonly onTrial: () => void;
  /** False only when there are no weights this GPU can run. A block can still be tried. */
  readonly canTry: boolean;
  /** For a model this device can't run: where to see it measured on another machine. */
  readonly referenceTo?: string | null;
  readonly trialing?: string | null;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Preflight"
      description="Checked before anything downloads. Only a trial load proves a big model fits."
      badge={props.badge}
    >
      {props.model && props.status ? (
        <div
          className={`space-y-2 rounded-md border p-3 ${STYLE[props.status]}`}
          data-testid="preflight"
        >
          <p className="font-medium">
            {props.model}: <span data-testid="preflight-status">{props.status}</span>
          </p>
          <ul className="list-disc pl-5 text-xs" data-testid="preflight-reasons">
            {props.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {props.referenceTo ? (
            <Link
              to={props.referenceTo}
              className="block text-xs underline underline-offset-4"
              data-testid="preflight-reference"
            >
              See it compared in Lab 04, with runs from a bigger machine →
            </Link>
          ) : null}
          <Button
            variant="outline"
            disabled={!props.canTry || !!props.trialing}
            onClick={props.onTrial}
            data-testid="trial-load"
          >
            {props.status === "block" && props.canTry ? "Try anyway" : "Trial load"}
          </Button>
          {props.trialing ? <p className="font-mono text-xs">{props.trialing}</p> : null}
        </div>
      ) : (
        <p className="text-muted-foreground">Pick a model above to check it.</p>
      )}
    </Panel>
  );
}
