import { useEffect, useId, useState } from "react";
import { listLiveMatchIds } from "@/api/matches";
import { subscribeToChanges } from "@/api/realtime";

/**
 * Number of matches currently live (match status, not stream status).
 * One initial query + one realtime channel; the live set is maintained from
 * payloads, so score updates cause no extra requests and nothing is polled.
 */
export function useLiveMatchCount(): number {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  // supabase-js returns the SAME channel object for a repeated topic name, and
  // adding callbacks to an already-subscribed channel throws. A unique name per
  // hook instance makes that collision impossible.
  const channelName = `nav-live-matches-${useId()}`;

  useEffect(() => {
    let cancelled = false;
    listLiveMatchIds()
      .then((live) => {
        if (!cancelled) setIds(new Set(live));
      })
      .catch(() => undefined);

    const unsubscribe = subscribeToChanges<{ id?: string; status?: string }>(
      { channel: channelName, table: "matches" },
      ({ type, row, old }) => {
        const r = type === "DELETE" ? old : row;
        if (!r?.id) return;
        const id = r.id;
        setIds((curr) => {
          const live = type !== "DELETE" && r.status === "live";
          if (live === curr.has(id)) return curr;
          const next = new Set(curr);
          if (live) next.add(id); else next.delete(id);
          return next;
        });
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [channelName]);

  return ids.size;
}
