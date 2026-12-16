import type { LocalCostWeights } from "@workbench/core/models";
import { Field } from "./settings";

const INPUTS = [
  { id: "time", label: "Time (per second)" },
  { id: "memory", label: "Memory (per GB)" },
  { id: "load", label: "Load (share per brief)" },
] as const;

/** Stretch 1: the weights behind the Local cost column, for the learner to choose and defend. */
export function LocalWeightsBar(props: {
  readonly weights: LocalCostWeights;
  readonly onChange: (weights: LocalCostWeights) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-end gap-3">
        {INPUTS.map(({ id, label }) => (
          <Field key={id} label={label}>
            <input
              className="w-28 rounded-md border px-2 py-1"
              type="number"
              min={0}
              step={0.1}
              value={props.weights[id]}
              onChange={(e) =>
                props.onChange({ ...props.weights, [id]: Math.max(0, Number(e.target.value)) })
              }
              data-testid={`local-weight-${id}`}
            />
          </Field>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Local cost = time × s/case + memory × GB + load × warm load. Lower is cheaper. A load share
        of 0.1 means ten briefs per load. Can you defend your weights?
      </p>
    </div>
  );
}
