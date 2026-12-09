import { Button } from "@workbench/ui/components/button";
import type { CapabilityProfile, Device, Dtype, ModelEntry } from "@workbench/core/models";
import { useState, type ReactNode } from "react";
import { formatBytes } from "./model-pack-card";
import { Panel } from "./panel";

/** Why a device × dtype can't run here, or null when it can. */
export const whyDisabled = (
  profile: CapabilityProfile,
  model: ModelEntry,
  device: Device,
  dtype: Dtype,
): string | null => {
  if (model.dtypes[dtype] === undefined) return `${model.label} doesn't ship ${dtype}`;
  if (device === "webgpu" && !profile.webgpu.available) return "no WebGPU adapter";
  if (dtype === "q4f16" && device === "wasm") return "q4f16 needs WebGPU";
  if (dtype === "q4f16" && !profile.webgpu.shaderF16) return "needs shader-f16";
  return null;
};

const DEVICES: readonly Device[] = ["webgpu", "wasm"];
const DTYPES: readonly Dtype[] = ["q4", "q4f16", "q8"];

/** An option that says why it's disabled. */
const option = (value: string, label: string, reason: string | null) => (
  <option key={value} value={value} disabled={reason !== null} data-testid={`option-${value}`}>
    {reason ? `${label} (${reason})` : label}
  </option>
);

/** The run matrix: pick model, device, and dtype, see the download size, and run the bench. */
export function RunMatrix(props: {
  readonly profile: CapabilityProfile;
  readonly models: readonly ModelEntry[];
  readonly run: (model: ModelEntry, device: Device, dtype: Dtype) => Promise<void>;
  /** Stretch: a first-token-only bench. Returns a line to show. */
  readonly runFirstToken?: (model: ModelEntry, device: Device, dtype: Dtype) => Promise<string>;
  readonly badge?: ReactNode;
}) {
  const [modelId, setModelId] = useState(props.models[0]?.id ?? "");
  const [device, setDevice] = useState<Device>(props.profile.webgpu.available ? "webgpu" : "wasm");
  const [dtype, setDtype] = useState<Dtype>("q4");
  const [busy, setBusy] = useState(false);
  const [ttft, setTtft] = useState<string | null>(null);
  const model = props.models.find((m) => m.id === modelId);
  const blocked = model ? whyDisabled(props.profile, model, device, dtype) : "pick a model";

  const start = async () => {
    if (!model || blocked) return;
    setBusy(true);
    await props.run(model, device, dtype);
    setBusy(false);
  };

  return (
    <Panel
      title="Run matrix"
      description="Same bench, different device and weights. Pick, then run: a fixed prompt, 64 tokens, 3 runs."
      badge={props.badge}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        <select
          className="rounded-md border bg-background px-2 py-1.5"
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
          aria-label="Model"
          data-testid="matrix-model"
        >
          {props.models.map((m) => option(m.id, m.label, null))}
        </select>
        <select
          className="rounded-md border bg-background px-2 py-1.5"
          value={device}
          onChange={(e) => setDevice(e.target.value as Device)}
          aria-label="Device"
          data-testid="matrix-device"
        >
          {DEVICES.map((d) =>
            option(
              d,
              d,
              d === "webgpu" && !props.profile.webgpu.available ? "no WebGPU adapter" : null,
            ),
          )}
        </select>
        <select
          className="rounded-md border bg-background px-2 py-1.5"
          value={dtype}
          onChange={(e) => setDtype(e.target.value as Dtype)}
          aria-label="Dtype"
          data-testid="matrix-dtype"
        >
          {DTYPES.map((d) =>
            option(d, d, model ? whyDisabled(props.profile, model, device, d) : null),
          )}
        </select>
      </div>
      <p className="text-muted-foreground" data-testid="matrix-size">
        {model?.dtypes[dtype]
          ? `Download: ${formatBytes(model.dtypes[dtype] ?? 0)}. Each dtype is a separate download.`
          : blocked}
      </p>
      <div className="flex gap-2">
        <Button onClick={start} disabled={busy || blocked !== null} data-testid="matrix-run">
          {busy ? "Running…" : "Run"}
        </Button>
        {props.runFirstToken ? (
          <Button
            variant="outline"
            disabled={busy || blocked !== null}
            data-testid="matrix-ttft"
            onClick={async () => {
              if (!model || !props.runFirstToken) return;
              setBusy(true);
              setTtft(await props.runFirstToken(model, device, dtype));
              setBusy(false);
            }}
          >
            First token ×10
          </Button>
        ) : null}
      </div>
      {ttft ? (
        <p className="font-mono text-xs" data-testid="matrix-ttft-result">
          {ttft}
        </p>
      ) : null}
    </Panel>
  );
}
