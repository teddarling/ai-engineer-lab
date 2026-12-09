import { Switch } from "@workbench/ui/components/switch";
import { Link } from "react-router";

/** Props for the header: the Course mode switch is controlled by the app. */
export interface SiteHeaderProps {
  readonly courseMode: boolean;
  readonly onCourseModeChange: (on: boolean) => void;
}

/** The bar at the top of every page, with the Course mode switch. */
export function SiteHeader({ courseMode, onCourseModeChange }: SiteHeaderProps) {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-8 py-3">
        <nav className="flex items-center gap-6 text-sm">
          <Link to="/" className="font-semibold tracking-tight">
            AI Engineer Lab
          </Link>
          <Link to="/workbench" className="text-muted-foreground hover:text-foreground">
            Workbench
          </Link>
          <Link to="/evals" className="text-muted-foreground hover:text-foreground">
            Evals
          </Link>
          <Link to="/setup" className="text-muted-foreground hover:text-foreground">
            Setup
          </Link>
          <Link to="/traces" className="text-muted-foreground hover:text-foreground">
            Traces
          </Link>
        </nav>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Course mode
          <Switch
            checked={courseMode}
            onCheckedChange={(on) => onCourseModeChange(on)}
            data-testid="course-mode"
          />
        </label>
      </div>
    </header>
  );
}
