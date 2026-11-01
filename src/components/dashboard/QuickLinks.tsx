import type { ComponentType } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, type LucideProps } from "lucide-react";

export interface QuickLink { to: string; label: string; description?: string; icon: ComponentType<LucideProps> }

/** Shortcut rows to the things people do most. */
export function QuickLinks({ links }: { links: QuickLink[] }) {
  return (
    <ul className="divide-y divide-border border border-border bg-card">
      {links.map((l) => (
        <li key={l.label}>
          <Link
            to={l.to}
            className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <l.icon className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{l.label}</span>
              {l.description && <span className="block truncate text-xs text-muted-foreground">{l.description}</span>}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
