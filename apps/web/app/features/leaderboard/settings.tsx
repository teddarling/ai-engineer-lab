import type { Device, Dtype } from "@workbench/core/models";
import type { ReactNode } from "react";
import type { Job } from "./queue";

/** "auto": q4f16 with shader-f16, q4 without. */
export type Weights = Dtype | "auto";

/** The settings every queued cell gets. */
export interface LabSettings {
  readonly cases: Job["cases"];
  readonly repeats: number;
  readonly temperature: number;
  readonly device: Device;
  readonly weights: Weights;
  readonly thinking: boolean;
}

export function Field(props: { readonly label: string; readonly children: ReactNode }) {
  return (
    <label className="space-y-1 text-xs">
      <span className="block text-muted-foreground">{props.label}</span>
      {props.children}
    </label>
  );
}

/** The controls above the matrix. */
export function SettingsBar(props: {
  readonly settings: LabSettings;
  readonly disabled: boolean;
  readonly counts: { readonly smoke: number; readonly all: number };
  readonly onChange: (settings: LabSettings) => void;
}) {
  const { settings: s, onChange, disabled } = props;
  const box = "rounded-md border px-2 py-1";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Briefs">
          <select
            className={box}
            disabled={disabled}
            value={s.cases}
            onChange={(e) => onChange({ ...s, cases: e.target.value as Job["cases"] })}
            data-testid="lab-cases"
          >
            <option value="smoke">Smoke subset ({props.counts.smoke})</option>
            <option value="all">Every golden brief ({props.counts.all})</option>
          </select>
        </Field>
        <Field label="Repeats">
          <select
            className={box}
            disabled={disabled}
            value={s.repeats}
            onChange={(e) => onChange({ ...s, repeats: Number(e.target.value) })}
            data-testid="lab-repeats"
          >
            <option value={1}>×1</option>
            <option value={3}>×3</option>
          </select>
        </Field>
        <Field label="Temperature">
          <select
            className={box}
            disabled={disabled}
            value={s.temperature}
            onChange={(e) => onChange({ ...s, temperature: Number(e.target.value) })}
            data-testid="lab-temperature"
          >
            <option value={0}>0</option>
            <option value={0.7}>0.7</option>
          </select>
        </Field>
        <Field label="Device">
          <select
            className={box}
            disabled={disabled}
            value={s.device}
            onChange={(e) => {
              const device = e.target.value as Device;
              // WASM is slow: start it on the subset, once. Both can be changed back.
              onChange(
                device === "wasm"
                  ? { ...s, device, weights: "auto", cases: "smoke", repeats: 1 }
                  : { ...s, device },
              );
            }}
            data-testid="lab-device"
          >
            <option value="webgpu">WebGPU</option>
            <option value="wasm">WASM (reference)</option>
          </select>
        </Field>
        <Field label="Weights">
          <select
            className={box}
            disabled={disabled}
            value={s.weights}
            onChange={(e) => onChange({ ...s, weights: e.target.value as Weights })}
            data-testid="lab-weights"
          >
            <option value="auto">auto</option>
            <option value="q4f16">q4f16</option>
            <option value="q4">q4</option>
            <option value="q8">q8</option>
          </select>
        </Field>
        <label className="flex items-center gap-1 py-1 text-xs">
          <input
            type="checkbox"
            disabled={disabled}
            checked={s.thinking}
            onChange={(e) => onChange({ ...s, thinking: e.target.checked })}
            data-testid="lab-thinking"
          />
          thinking (models with a switch)
        </label>
      </div>
      {s.device === "wasm" ? (
        <p className="text-xs text-amber-700">
          WASM is here for reference and runs about 20 times slower. The smallest model on the smoke
          subset is enough to see the gap. Anything bigger can take hours.
        </p>
      ) : null}
    </div>
  );
}
