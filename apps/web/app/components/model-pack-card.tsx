import type { Dtype, Tier } from "@workbench/core/models";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One model in the pack, with the dtype the app picked for this device. */
export interface PackItem {
  readonly id: string;
  readonly label: string;
  readonly dtype: Dtype;
  readonly bytes: number;
}

/** Bytes as "1.23 GB" (decimal, like download sizes on the Hub). */
export const formatBytes = (bytes: number): string =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${Math.round(bytes / 1e6)} MB`;

/** The model pack: everything the course downloads at this tier, shown before anything downloads. */
export function ModelPackCard(props: {
  readonly tier: Tier;
  readonly items: readonly PackItem[];
  readonly totalBytes: number;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Model pack"
      description={`What the course downloads at tier ${props.tier}, so you know before you start.`}
      badge={props.badge}
    >
      <table className="w-full font-mono text-xs">
        <tbody className="divide-y">
          {props.items.map((item) => (
            <tr key={item.id}>
              <td className="py-1.5 pr-2 font-sans text-sm">{item.label}</td>
              <td className="py-1.5 pr-2 text-muted-foreground">{item.dtype}</td>
              <td className="py-1.5 text-right">{formatBytes(item.bytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex justify-between border-t pt-2 font-medium">
        <span>Total</span>
        <span className="font-mono" data-testid="pack-total">
          {formatBytes(props.totalBytes)}
        </span>
      </p>
    </Panel>
  );
}
