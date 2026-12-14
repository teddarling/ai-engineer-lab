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
        <CardContent className="flex flex-col gap-2 text-sm">
          <Link className="underline underline-offset-4" to="/labs/00-setup">
            Lab 00: Hello, worker
          </Link>
          <Link className="underline underline-offset-4" to="/labs/01-first-model">
            Lab 01: WASM vs WebGPU bench
          </Link>
          <Link className="underline underline-offset-4" to="/labs/02-prompts-streaming">
            Lab 02: Prompt playground
          </Link>
          <Link className="underline underline-offset-4" to="/labs/03-json">
            Lab 03: JSON torture test
          </Link>
          <Link className="underline underline-offset-4" to="/labs/04-model-ladder">
            Lab 04: Your machine's leaderboard
          </Link>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>App</CardTitle>
          <CardDescription>The Workbench and its tools.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <Link className="underline underline-offset-4" to="/workbench">
            Workbench: brief in, draft out
          </Link>
          <Link className="underline underline-offset-4" to="/evals">
            Evals: the golden set and your reviews
          </Link>
          <Link className="underline underline-offset-4" to="/setup">
            Setup: your device and models
          </Link>
          <Link className="underline underline-offset-4" to="/traces">
            Traces: every model call
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
