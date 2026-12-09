import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workbench/ui/components/card";
import { Link } from "react-router";

/** Course home. Each module adds a link to its lab here. */
export default function Home() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">AI Engineer Lab</h1>
        <p className="text-muted-foreground">
          The Creator Workbench, built one module at a time. Everything runs in this tab.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Labs</CardTitle>
          <CardDescription>Each module adds a lab page here.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link className="text-sm underline underline-offset-4" to="/labs/00-setup">
            Lab 00: Hello, worker
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
