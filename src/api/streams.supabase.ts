import { supabase } from "@/integrations/supabase/client";
import { isParseFail, isStreamStatus, parseYouTubeUrl, type StreamStatus } from "@/lib/youtube";
import { STREAM_COLUMNS as COLUMNS, StreamError, toLiveStream, toStreamError, type LiveStream } from "./streams.pure";

// ---------------------------------------------------------------- reads ----

/** Single stream for a match. RLS decides visibility (managers also see disabled). */
export async function fetchStreamForMatch(matchId: string): Promise<LiveStream | null> {
  const { data, error } = await supabase
    .from("live_streams")
    .select(COLUMNS)
    .eq("match_id", matchId)
    .maybeSingle();
  if (error) throw toStreamError(error);
  return toLiveStream(data);
}

/** Enabled streams for one event (public page). Explicit is_enabled filter so
 *  managers viewing the public page don't see their disabled drafts either. */
export async function fetchPublicStreamsForEvent(eventId: string): Promise<LiveStream[]> {
  const { data, error } = await supabase
    .from("live_streams")
    .select(COLUMNS)
    .eq("event_id", eventId)
    .eq("is_enabled", true);
  if (error) throw toStreamError(error);
  return (data ?? []).map(toLiveStream).filter((s): s is LiveStream => !!s);
}

/** Enabled streams for a set of matches (list pages). */
export async function fetchPublicStreamsForMatches(matchIds: string[]): Promise<LiveStream[]> {
  if (matchIds.length === 0) return [];
  const { data, error } = await supabase
    .from("live_streams")
    .select(COLUMNS)
    .in("match_id", matchIds)
    .eq("is_enabled", true);
  if (error) throw toStreamError(error);
  return (data ?? []).map(toLiveStream).filter((s): s is LiveStream => !!s);
}

/** All streams (any enabled state) for an event — organizer view; RLS-scoped. */
export async function fetchManagedStreamsForEvent(eventId: string): Promise<LiveStream[]> {
  const { data, error } = await supabase
    .from("live_streams")
    .select(COLUMNS)
    .eq("event_id", eventId);
  if (error) throw toStreamError(error);
  return (data ?? []).map(toLiveStream).filter((s): s is LiveStream => !!s);
}

// --------------------------------------------------------------- writes ----

import type { SaveStreamInput } from "./streams.pure";

/** Create or update the stream for a match. Throws StreamError. */
export async function saveStream(input: SaveStreamInput): Promise<LiveStream> {
  // Validate at the persistence boundary as well as in the form.
  const parsed = parseYouTubeUrl(input.url);
  if (isParseFail(parsed)) throw new StreamError("invalid", parsed.message);
  if (!isStreamStatus(input.status)) throw new StreamError("invalid", "Choose a valid stream status.");

  const fields = {
    youtube_video_id: parsed.videoId,
    youtube_url: parsed.normalizedUrl,
    status: input.status,
    is_enabled: input.isEnabled,
  };

  try {
    if (!input.existing) {
      const { data, error } = await supabase
        .from("live_streams")
        .insert({ match_id: input.matchId, ...fields })
        .select(COLUMNS)
        .single();
      if (error) throw error;
      const saved = toLiveStream(data);
      if (!saved) throw new StreamError("unknown");
      return saved;
    }

    // Update only if nobody changed the row since it was loaded.
    const { data, error } = await supabase
      .from("live_streams")
      .update(fields)
      .eq("id", input.existing.id)
      .eq("updated_at", input.existing.updated_at)
      .select(COLUMNS);
    if (error) throw error;

    const saved = toLiveStream((data ?? [])[0]);
    if (saved) return saved;

    // Zero rows updated: either someone else edited it, it's gone, or RLS hid it.
    const { data: current, error: reloadErr } = await supabase
      .from("live_streams")
      .select("id")
      .eq("id", input.existing.id)
      .maybeSingle();
    if (reloadErr) throw reloadErr;
    throw new StreamError(current ? "conflict" : "not_found");
  } catch (err) {
    throw toStreamError(err);
  }
}

/** Remove the stream association only. Match, score and event are untouched. */
export async function removeStream(id: string): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("live_streams")
      .delete()
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!data || data.length === 0) throw new StreamError("not_found");
  } catch (err) {
    throw toStreamError(err);
  }
}
