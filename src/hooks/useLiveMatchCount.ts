import { useEffect, useState } from "react";
import { listLiveMatchIds } from "@/api/matches";
import { subscribeToChanges } from "@/api/realtime";

/**
 * Number of matches currently live (match status, not stream status).
 * One initial query, then the live set is maintained from change events
 * (the realtime layer polls the server), so score updates cause no extra queries.
 */
export function useLiveMatchCount(): number {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    listLiveMatchIds()
      .then((live) => {
        if (!cancelled) setIds(new Set(live));
      })
      .catch(() => undefined);

    const unsubscribe = subscribeToChanges<{ id?: string; status?: string }>(
      { kind: "matches" },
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
  }, []);

  return ids.size;
}
