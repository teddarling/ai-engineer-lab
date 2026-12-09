import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workbench/ui/components/card";

/** One worksheet row: what to change, what to predict first, and what to record. */
export interface WorksheetTask {
  readonly change: string;
  readonly predict: string;
  readonly record: string;
}

/** The lab worksheet: predict first, then run it and write down what happened. */
export function Worksheet({ tasks }: { readonly tasks: readonly WorksheetTask[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Worksheet</CardTitle>
        <CardDescription>
          For each row, write your prediction down before you run it.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-2 pr-4 font-medium">#</th>
              <th className="py-2 pr-4 font-medium">Change</th>
              <th className="py-2 pr-4 font-medium">Predict</th>
              <th className="py-2 font-medium">Run and record</th>
            </tr>
          </thead>
          <tbody className="divide-y align-top">
            {tasks.map((task, i) => (
              <tr key={task.change}>
                <td className="py-2 pr-4 font-mono">{i + 1}</td>
                <td className="py-2 pr-4">{task.change}</td>
                <td className="py-2 pr-4">{task.predict}</td>
                <td className="py-2">{task.record}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
