import { Badge } from "@workbench/ui/components/badge";
import { Button } from "@workbench/ui/components/button";
import { Switch } from "@workbench/ui/components/switch";
import { atReportingCap, type CapabilityProfile } from "@workbench/core/models";
import { useState, type ReactNode } from "react";
import { Panel } from "./panel";

const gb = (bytes?: number) => (bytes === undefined ? "—" : `${(bytes / 2 ** 30).toFixed(1)} GiB`);
/** navigator.deviceMemory tops out here: a 48 GB or 128 GB machine also reports 32. */
const MEMORY_CAP_GB = 32;
const memory = (hint?: number) =>
  hint === undefined
    ? "—"
    : hint >= MEMORY_CAP_GB
      ? `${hint} GB (the most Chrome reports, yours may be more)`
      : `${hint} GB`;
const yesNo = (value: boolean) => (value ? "yes" : "no");

function Row(props: { readonly label: string; readonly value: ReactNode; readonly id: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{props.label}</dt>
      <dd className="text-right font-mono" data-testid={props.id}>
        {props.value}
      </dd>
    </div>
  );
}

/**
 * The device check: the recommended tier, the reasons for it in plain words, and the
 * facts behind them. Copy device profile puts the JSON on the clipboard for help requests.
 */
export function CapabilityCard(props: {
  readonly profile: CapabilityProfile;
  /** True once a bench backs the tier (lesson 01-04). */
  readonly measured: boolean;
  readonly onForceWasmChange: (on: boolean) => void;
  readonly onCopy: () => Promise<void>;
  readonly badge?: ReactNode;
}) {
  const { profile } = props;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await props.onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const adapter = [profile.webgpu.vendor, profile.webgpu.architecture].filter(Boolean).join(" · ");

  return (
    <Panel
      title="This device"
      description="What the browser reports, and what it means for the course."
      badge={props.badge}
    >
      <div className="flex items-center gap-3">
        <span className="text-muted-foreground">Recommended tier</span>
        <Badge data-testid="tier">{profile.recommendedTier}</Badge>
        <span className="text-muted-foreground" data-testid="tier-basis">
          {props.measured ? "measured" : "estimated"}
        </span>
      </div>
      <ul className="list-disc space-y-1 pl-5" data-testid="tier-reasons">
        {profile.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      <dl className="divide-y">
        <Row label="WebGPU adapter" value={yesNo(profile.webgpu.available)} id="cap-webgpu" />
        <Row label="Adapter" value={adapter || "—"} id="cap-adapter" />
        <Row label="shader-f16" value={yesNo(profile.webgpu.shaderF16)} id="cap-f16" />
        <Row label="maxBufferSize" value={gb(profile.webgpu.maxBufferSize)} id="cap-max-buffer" />
        <Row label="WASM threads" value={yesNo(profile.wasm.threads)} id="cap-threads" />
        <Row label="CPU threads" value={profile.wasm.hardwareConcurrency} id="cap-cpus" />
        <Row label="Memory hint" value={memory(profile.memoryGbHint)} id="cap-memory" />
        <Row
          label="Storage free"
          value={
            atReportingCap(profile.storage)
              ? "10 GiB or more (the most Chrome reports)"
              : gb(profile.storage.quotaBytes - profile.storage.usageBytes)
          }
          id="cap-storage"
        />
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2">
          <Switch
            checked={profile.forcedWasm}
            onCheckedChange={(on) => props.onForceWasmChange(on)}
            data-testid="force-wasm"
          />
          Force WASM
        </label>
        <Button variant="outline" onClick={copy} data-testid="copy-profile">
          {copied ? "Copied" : "Copy device profile"}
        </Button>
      </div>
    </Panel>
  );
}
