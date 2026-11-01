import { Link } from "react-router-dom";
import { LiveBadge } from "@/components/system";

/**
 * Contextual shortcut: appears only while at least one match is live. Not a navigation system.
 * Presentational: the layout fetches the count ONCE and passes it to every chip.
 */
export function LiveChip({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link
      to="/live"
      aria-label={`${count} ${count === 1 ? "match" : "matches"} live now`}
      className="inline-flex items-center border border-live/50 px-2 py-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <LiveBadge label={`${count} live`} />
    </Link>
  );
}
