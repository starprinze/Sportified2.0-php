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
// Authorization is enforced by the Laravel API (organisation membership and permission). Nothing here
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

/** Convert a backend/network failure into a safe StreamError. */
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

export const STREAM_COLUMNS = COLUMNS;

export interface SaveStreamInput {
  matchId: string;
  url: string;
  status: StreamStatus;
  isEnabled: boolean;
  /** Present when editing; id + updated_at drive optimistic concurrency. */
  existing?: Pick<LiveStream, "id" | "updated_at"> | null;
}
