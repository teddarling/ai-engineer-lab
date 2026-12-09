import { Button } from "@workbench/ui/components/button";
import { Textarea } from "@workbench/ui/components/textarea";
import { useState, type ReactNode } from "react";
import { Panel } from "./panel";

/** What running one query returns: rows, or an error message. */
export type SqlOutcome =
  | {
      readonly ok: true;
      readonly value: {
        readonly fields: readonly string[];
        readonly rows: readonly Record<string, unknown>[];
        readonly ms: number;
      };
    }
  | { readonly ok: false; readonly error: { readonly message: string } };

/** Queries from the lab worksheet, one click each. */
const EXAMPLES = [
  { label: "Vector distance", sql: "select '[1,2,3]'::vector <=> '[1,2,4]'::vector as distance;" },
  { label: "Perpendicular", sql: "select '[1,0]'::vector <=> '[0,1]'::vector as distance;" },
  {
    label: "Insert into app_meta",
    sql: "insert into app_meta (key, value) values ('first-visit', now()::text)\non conflict (key) do update set value = excluded.value, updated_at = now()\nreturning *;",
  },
  { label: "Read app_meta", sql: "select * from app_meta order by key;" },
  {
    label: "Add a lab note",
    sql: "insert into lab_notes (task, note) values (2, 'about 0.2 ms per ping') returning *;",
  },
] as const;

const show = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value));

/** A SQL box for the tab's own Postgres. */
export function SqlPanel({
  run,
  badge,
}: {
  readonly run: (sql: string) => Promise<SqlOutcome>;
  readonly badge?: ReactNode;
}) {
  const [sql, setSql] = useState<string>(EXAMPLES[0].sql);
  const [outcome, setOutcome] = useState<SqlOutcome | null>(null);
  const [running, setRunning] = useState(false);

  const submit = async (text: string) => {
    setRunning(true);
    setOutcome(await run(text));
    setRunning(false);
  };

  return (
    <Panel
      title="SQL"
      description="Postgres, running in this tab, stored in IndexedDB."
      badge={badge}
    >
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <Button
            key={example.label}
            size="sm"
            variant="outline"
            onClick={() => setSql(example.sql)}
          >
            {example.label}
          </Button>
        ))}
      </div>
      <Textarea
        className="min-h-24 font-mono text-xs"
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        aria-label="SQL"
        data-testid="sql-input"
      />
      <Button onClick={() => submit(sql)} disabled={running}>
        Run
      </Button>
      <div data-testid="sql-result" className="overflow-auto font-mono text-xs">
        {outcome === null ? (
          <p className="text-muted-foreground">No query run yet.</p>
        ) : outcome.ok ? (
          <>
            <table className="w-full">
              <thead>
                <tr>
                  {outcome.value.fields.map((f) => (
                    <th key={f} className="border-b py-1 pr-4 text-left font-medium">
                      {f}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {outcome.value.rows.map((row, i) => (
                  <tr key={i}>
                    {outcome.value.fields.map((f) => (
                      <td key={f} className="py-1 pr-4" data-testid={`sql-cell-${f}`}>
                        {show(row[f])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-muted-foreground">
              {outcome.value.rows.length} row(s) in {outcome.value.ms.toFixed(1)} ms
            </p>
          </>
        ) : (
          <p className="text-destructive">{outcome.error.message}</p>
        )}
      </div>
    </Panel>
  );
}
