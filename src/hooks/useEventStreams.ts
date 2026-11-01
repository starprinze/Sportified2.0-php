import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchPublicStreamsForEvent,
  fetchStreamForMatch,
  isPubliclyVisible,
  toLiveStream,
  type LiveStream,
} from "@/lib/liveStreams";

/**
 * Enabled live streams for one event, keyed by match id.
 *
 * - One initial query + one realtime channel (filtered by event_id) per page.
 * - Channel is removed on unmount / event change; no polling.
 * - Statuses shown here are the manually-set values, not detected from YouTube.
 *
 * Realtime caveat: Supabase applies RLS to realtime, so signed-out viewers
 * receive INSERT/UPDATE only while a row is enabled, and DELETE always. A
 * stream that is *disabled* therefore disappears for them on next open of the
 * match (see refreshMatch) or reload rather than instantly.
 */
export function useEventStreams(eventId: string | undefined) {
  const [streams, setStreams] = useState<Record<string, LiveStream>>({});

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    setStreams({});
    fetchPublicStreamsForEvent(eventId)
      .then((list) => {
        if (cancelled) return;
        const next: Record<string, LiveStream> = {};
        for (const s of list) next[s.match_id] = s;
        setStreams(next);
      })
      .catch(() => {
        /* Streams are supplementary; the match page must keep working. */
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (!eventId) return;
    const channel = supabase
      .channel(`live-streams-${eventId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_streams", filter: `event_id=eq.${eventId}` },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const old = payload.old as { match_id?: string };
            const matchId = old?.match_id;
            if (matchId) {
              setStreams((curr) => {
                if (!(matchId in curr)) return curr;
                const { [matchId]: _removed, ...rest } = curr;
                return rest;
              });
            }
            return;
          }
          const next = toLiveStream(payload.new);
          if (!next) return;
          setStreams((curr) => {
            if (isPubliclyVisible(next)) return { ...curr, [next.match_id]: next };
            const { [next.match_id]: _removed, ...rest } = curr;
            return rest;
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId]);

  /** Re-check one match (called when its details are opened). */
  const refreshMatch = useCallback(async (matchId: string) => {
    try {
      const fresh = await fetchStreamForMatch(matchId);
      setStreams((curr) => {
        if (isPubliclyVisible(fresh)) return { ...curr, [matchId]: fresh };
        if (!(matchId in curr)) return curr;
        const { [matchId]: _removed, ...rest } = curr;
        return rest;
      });
    } catch {
      /* keep whatever we already show */
    }
  }, []);

  return { streams, refreshMatch };
}
