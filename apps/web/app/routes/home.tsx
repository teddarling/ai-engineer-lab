import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workbench/ui/components/card";

/** Course home. Each module adds a link to its lab here. */
export default function Home() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-8">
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
        <CardContent className="text-sm text-muted-foreground">No labs yet.</CardContent>
      </Card>
    </main>
  );
}
