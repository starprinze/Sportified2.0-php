import { useCallback, useEffect, useState } from "react";
import { subscribeToChanges } from "@/api/realtime";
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
 * - One initial read, then the realtime layer (which polls the server) reports changes for the event.
 * - The subscription is removed on unmount / event change.
 * - Statuses shown here are the manually-set values, not detected from YouTube.
 * - Only enabled streams are public. A stream that is disabled disappears on the next poll or when its match is
 *   opened (see refreshMatch).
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
    return subscribeToChanges<{ match_id?: string }>(
      { kind: "live-streams", eventId },
      ({ type, row, old }) => {
        if (type === "DELETE") {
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
        const next = toLiveStream(row);
        if (!next) return;
        setStreams((curr) => {
          if (isPubliclyVisible(next)) return { ...curr, [next.match_id]: next };
          const { [next.match_id]: _removed, ...rest } = curr;
          return rest;
        });
      },
    );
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
