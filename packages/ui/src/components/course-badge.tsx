import { Badge } from "#components/badge";

/** Props: the module that added a panel, and where to read about it. */
export interface CourseBadgeProps {
  readonly module: string;
  readonly label: string;
  readonly href: string;
}

/** A small "M03" badge linking to the module that added this panel. Shown in Course mode. */
export function CourseBadge({ module, label, href }: CourseBadgeProps) {
  return (
    <Badge
      variant="outline"
      className="font-mono"
      title={`${label}: added in ${module}`}
      data-testid="course-badge"
      render={<a href={href} />}
    >
      {module}
    </Badge>
  );
}
