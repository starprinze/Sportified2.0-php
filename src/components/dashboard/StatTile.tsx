import type { ComponentType } from "react";
import { Link } from "react-router-dom";
import type { LucideProps } from "lucide-react";
import { cn } from "@/lib/utils";

/** One headline number that links to where it is managed. Square corners; the cut is reserved for score plates. */
export function StatTile({ label, value, icon: Icon, to, hint, className }: {
  label: string;
  /** undefined renders a dash (still loading or unavailable). */
  value: number | string | undefined;
  icon: ComponentType<LucideProps>;
  to: string;
  hint?: string;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "group block border border-border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
      </div>
      <div className="font-score mt-3 text-3xl sm:text-4xl" data-testid="stat-value">{value ?? "—"}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </Link>
  );
}
