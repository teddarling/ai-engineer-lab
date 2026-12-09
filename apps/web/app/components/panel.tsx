import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workbench/ui/components/card";
import type { ReactNode } from "react";

/** A lab card: title, one-line description, optional Course mode badge, and content. */
export function Panel(props: {
  readonly title: string;
  readonly description: string;
  readonly badge?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          {props.title} {props.badge}
        </CardTitle>
        <CardDescription>{props.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">{props.children}</CardContent>
    </Card>
  );
}
