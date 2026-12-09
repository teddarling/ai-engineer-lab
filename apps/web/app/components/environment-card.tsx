import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workbench/ui/components/card";
import type { ReactNode } from "react";

/** What the lab knows about this browser. Module 01 turns this into a full capability check. */
export interface Environment {
  readonly crossOriginIsolated: boolean;
  readonly webgpu: boolean;
  readonly storage: { readonly usageMb: number; readonly quotaMb: number } | null;
  readonly isChrome: boolean;
}

const yesNo = (value: boolean) => (value ? "yes" : "no");

function Row({
  label,
  value,
  testId,
}: {
  readonly label: string;
  readonly value: ReactNode;
  readonly testId: string;
}) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

/** Shows the environment facts, or dashes until they're known. */
export function EnvironmentCard({
  env,
  badge,
}: {
  readonly env?: Environment;
  readonly badge?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">Environment {badge}</CardTitle>
        <CardDescription>What this tab can do. Module 01 checks much more.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y text-sm">
          <Row
            label="crossOriginIsolated"
            value={env ? yesNo(env.crossOriginIsolated) : "—"}
            testId="env-isolated"
          />
          <Row label="navigator.gpu" value={env ? yesNo(env.webgpu) : "—"} testId="env-webgpu" />
          <Row
            label="Storage used / quota"
            value={env?.storage ? `${env.storage.usageMb} MB / ${env.storage.quotaMb} MB` : "—"}
            testId="env-storage"
          />
          <Row label="Chrome" value={env ? yesNo(env.isChrome) : "—"} testId="env-chrome" />
        </dl>
        {env && !env.isChrome ? (
          <p className="mt-3 text-sm text-muted-foreground">
            The course is built for Chrome. This browser may work, but it isn't supported.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
