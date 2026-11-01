import { supabase } from "@/integrations/supabase/client";
import {
  isParseFail,
  isStreamStatus,
  isValidVideoId,
  parseYouTubeUrl,
  type StreamStatus,
} from "@/lib/youtube";

// ============================================================================
// Live streams data access.
//
// Authorization is enforced by Supabase RLS (can_manage_event). Nothing here
// is a security control on its own; it only validates early for good UX and
// turns database errors into messages that do not expose internals.
// ============================================================================

export interface LiveStream {
  id: string;
  match_id: string;
  event_id: string;
  youtube_video_id: string;
  youtube_url: string;
  status: StreamStatus;
  is_enabled: boolean;
  /** Also the optimistic-concurrency token. Keep as the exact string returned. */
  updated_at: string;
}

const COLUMNS =
  "id,match_id,event_id,youtube_video_id,youtube_url,status,is_enabled,updated_at";

export type StreamErrorCode =
  | "invalid"
  | "permission"
  | "duplicate"
  | "match_missing"
  | "conflict"
  | "not_found"
  | "network"
  | "unknown";

export const STREAM_ERROR_MESSAGE: Record<Exclude<StreamErrorCode, "invalid">, string> = {
  permission: "You don't have permission to manage this stream.",
  duplicate: "This match already has a stream. Reload and edit the existing one.",
  match_missing: "This match no longer exists.",
  conflict: "Someone else changed this stream while you were editing. The latest version has been loaded — review it and save again.",
  not_found: "This stream was already removed, or you no longer have access to it.",
  network: "Couldn't reach the server. Check your connection and try again.",
  unknown: "Something went wrong while saving. Please try again.",
};

export class StreamError extends Error {
  code: StreamErrorCode;
  constructor(code: StreamErrorCode, message?: string) {
    super(message ?? STREAM_ERROR_MESSAGE[code as Exclude<StreamErrorCode, "invalid">] ?? "Invalid stream");
    this.name = "StreamError";
    this.code = code;
  }
}

/** Convert a Supabase/PostgREST/network failure into a safe StreamError. */
export function toStreamError(err: unknown): StreamError {
  if (err instanceof StreamError) return err;
  const e = (err ?? {}) as { code?: string; message?: string; status?: number };
  const code = e.code ?? "";
  const msg = e.message ?? "";

  if (code === "23505") return new StreamError("duplicate");
  if (code === "23503") return new StreamError("match_missing");
  if (code === "23514") {
    return new StreamError("invalid", "That stream isn't valid. Check the YouTube link and status.");
  }
  if (code === "42501" || code === "PGRST301" || code === "PGRST302" || code === "PGRST303" || e.status === 401 || e.status === 403) {
    return new StreamError("permission");
  }
  if (!code && (err instanceof TypeError || /failed to fetch|network|load failed|fetch/i.test(msg))) {
    return new StreamError("network");
  }
  return new StreamError("unknown");
}

/** Defensive row → model conversion. A row that fails validation is dropped
 *  rather than rendered, so a bad record can never produce a bad embed URL. */
export function toLiveStream(row: unknown): LiveStream | null {
  const r = row as Record<string, unknown> | null;
  if (!r || typeof r !== "object") return null;
  if (!isValidVideoId(r.youtube_video_id) || !isStreamStatus(r.status)) return null;
  if (typeof r.id !== "string" || typeof r.match_id !== "string") return null;
  return {
    id: r.id,
    match_id: r.match_id,
    event_id: String(r.event_id ?? ""),
    youtube_video_id: r.youtube_video_id,
    youtube_url: String(r.youtube_url ?? ""),
    status: r.status,
    is_enabled: r.is_enabled === true,
    updated_at: String(r.updated_at ?? ""),
  };
}

/** True only when viewers should see anything for this stream. */
export function isPubliclyVisible(s: LiveStream | null | undefined): boolean {
  return !!s && s.is_enabled === true && isValidVideoId(s.youtube_video_id);
}

/** Badge/indicator rule: enabled AND manually marked Live. A saved URL alone
 *  never makes a match "live". */
export function isStreamLive(s: LiveStream | null | undefined): boolean {
  return isPubliclyVisible(s) && s.status === "live";
}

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

export interface SaveStreamInput {
  matchId: string;
  url: string;
  status: StreamStatus;
  isEnabled: boolean;
  /** Present when editing; id + updated_at drive optimistic concurrency. */
  existing?: Pick<LiveStream, "id" | "updated_at"> | null;
}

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
