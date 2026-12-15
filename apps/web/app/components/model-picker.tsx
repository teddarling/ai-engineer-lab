import { Button } from "@workbench/ui/components/button";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One model as the picker shows it: how well it fits this device, and why. */
export interface PickerRow {
  readonly id: string;
  readonly label: string;
  readonly fit: "good" | "slow" | "too-big";
  /** "q4f16 · 2.83 GB", or empty when it can't run here. */
  readonly weights: string;
  readonly reasons: readonly string[];
  readonly isDefault: boolean;
  readonly optIn: boolean;
  /** False only when there are no weights this GPU can run. */
  readonly canTry: boolean;
}

const BADGE: Record<PickerRow["fit"], string> = {
  good: "bg-green-100 text-green-900",
  slow: "bg-amber-100 text-amber-900",
  "too-big": "bg-red-100 text-red-900",
};

/**
 * Every text model, with a fit for this device and plain-language reasons. Large opt-in
 * models ask for confirmation (size and free space) before anything downloads.
 */
export function ModelPicker(props: {
  readonly rows: readonly PickerRow[];
  readonly chosen: string | null;
  readonly onChoose: (id: string) => void;
  /** Shown when an opt-in model is chosen: the size and free-space line, and the confirm button. */
  readonly confirm?: { readonly message: string; readonly onConfirm: () => void } | null;
  readonly status?: ReactNode;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Pick a model"
      description="What fits this device, from the capability check. Sizes are about right; the registry is updated when they change."
      badge={props.badge}
    >
      <ul className="space-y-2" data-testid="model-picker">
        {props.rows.map((row) => (
          <li
            key={row.id}
            className={`rounded-md border p-2 ${props.chosen === row.id ? "border-primary" : ""}`}
            data-testid="picker-row"
            data-fit={row.fit}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-xs ${BADGE[row.fit]}`}
                data-testid="picker-fit"
              >
                {row.fit}
              </span>
              <strong>{row.label}</strong>
              {row.isDefault ? (
                <span className="text-xs text-muted-foreground">(default)</span>
              ) : null}
              {row.optIn ? <span className="text-xs text-muted-foreground">(opt-in)</span> : null}
              <span className="ml-auto font-mono text-xs text-muted-foreground">{row.weights}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => props.onChoose(row.id)}
                data-testid="picker-choose"
              >
                {row.fit !== "too-big" ? "Use" : row.canTry ? "Try anyway" : "Why?"}
              </Button>
            </div>
            {row.reasons.length ? (
              <ul
                className="mt-1 list-disc pl-5 text-xs text-muted-foreground"
                data-testid="picker-reasons"
              >
                {row.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {props.confirm ? (
        <div
          className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3"
          data-testid="picker-confirm"
        >
          <p>{props.confirm.message}</p>
          <Button onClick={props.confirm.onConfirm} data-testid="picker-confirm-download">
            Download it
          </Button>
        </div>
      ) : null}
      {props.status}
    </Panel>
  );
}
