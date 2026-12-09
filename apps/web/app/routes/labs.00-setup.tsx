import { EnvironmentCard } from "~/components/environment-card";

/** Lab 00: Hello, worker. Each lesson in Module 00 adds a panel here. */
export default function Lab00() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Lab 00: Hello, worker</h1>
        <p className="text-muted-foreground">
          Check that your setup works, and get a first feel for the boundary every model call will
          cross.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-2">
        <EnvironmentCard />
      </div>
    </main>
  );
}
