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
        <Link to="/" className="font-semibold tracking-tight">
          AI Engineer Lab
        </Link>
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
