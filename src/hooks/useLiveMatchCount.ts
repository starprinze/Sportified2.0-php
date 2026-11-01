import { useEffect, useId, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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
    supabase
      .from("matches")
      .select("id")
      .eq("status", "live")
      .limit(200)
      .then(({ data }) => {
        if (!cancelled && data) setIds(new Set(data.map((r: { id: string }) => r.id)));
      });

    const channel = supabase
      .channel(channelName)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches" }, (payload) => {
        const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as { id?: string; status?: string };
        if (!row?.id) return;
        setIds((curr) => {
          const live = payload.eventType !== "DELETE" && row.status === "live";
          if (live === curr.has(row.id)) return curr;
          const next = new Set(curr);
          if (live) next.add(row.id); else next.delete(row.id);
          return next;
        });
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [channelName]);

  return ids.size;
}
