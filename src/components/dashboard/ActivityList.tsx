import { formatDistanceToNow } from "date-fns";
import { Activity } from "lucide-react";
import type { ActivityItem } from "@/api/dashboards";
import { EmptyState } from "@/components/system";

/** Latest notifications as a plain list: what happened, and how long ago. */
export function ActivityList({ items, emptyText = "Results, new teams and announcements will appear here." }: {
  items: ActivityItem[];
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <EmptyState icon={<Activity className="h-8 w-8" aria-hidden />} title="No activity yet" description={emptyText} />;
  }
  return (
    <ul className="divide-y divide-border border border-border bg-card">
      {items.map((a) => (
        <li key={a.id} className="px-4 py-3">
          <p className="text-sm font-medium">{a.title}</p>
          {a.body && <p className="mt-0.5 truncate text-sm text-muted-foreground">{a.body}</p>}
          <time dateTime={a.created_at} className="mt-1 block text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
          </time>
        </li>
      ))}
    </ul>
  );
}
