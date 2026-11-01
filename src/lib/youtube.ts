// ============================================================================
// YouTube URL validation & normalisation
//
// Sportified only ever stores a validated 11-character video id plus a
// canonical watch URL, and only ever builds the embed URL from that id.
// User input is never rendered as HTML and never used as an iframe src.
// ============================================================================

export const STREAM_STATUSES = ["scheduled", "live", "offline", "ended"] as const;
export type StreamStatus = (typeof STREAM_STATUSES)[number];

export const STREAM_STATUS_LABEL: Record<StreamStatus, string> = {
  scheduled: "Scheduled",
  live: "Live",
  offline: "Offline",
  ended: "Ended",
};

export function isStreamStatus(v: unknown): v is StreamStatus {
  return typeof v === "string" && (STREAM_STATUSES as readonly string[]).includes(v);
}

/** Exact-match allow-list. Suffix matching is deliberately avoided so that
 *  hosts like "evil-youtube.com" or "youtube.com.evil.io" can never pass. */
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isValidVideoId(id: unknown): id is string {
  return typeof id === "string" && VIDEO_ID_RE.test(id);
}

export type YouTubeParseErrorCode =
  | "empty"
  | "html"
  | "invalid_url"
  | "unsupported_protocol"
  | "unsupported_domain"
  | "unsupported_path"
  | "missing_video_id"
  | "malformed_video_id";

export const YOUTUBE_ERROR_MESSAGE: Record<YouTubeParseErrorCode, string> = {
  empty: "Paste a YouTube video link.",
  html: "Paste the video link only — embed code or HTML isn't accepted.",
  invalid_url: "That doesn't look like a valid link. Copy the full address from your browser or YouTube's Share button.",
  unsupported_protocol: "Only http(s) YouTube links are supported.",
  unsupported_domain: "Only YouTube links are supported (youtube.com or youtu.be).",
  unsupported_path:
    "That YouTube link isn't a specific video. Open the live video itself and copy its link (channel and playlist links can't be used).",
  missing_video_id: "No video ID found in that link.",
  malformed_video_id: "The video ID in that link isn't valid. YouTube video IDs are 11 characters.",
};

export interface YouTubeParseOk {
  ok: true;
  videoId: string;
  normalizedUrl: string;
  embedUrl: string;
}
export interface YouTubeParseFail {
  ok: false;
  code: YouTubeParseErrorCode;
  message: string;
}
export type YouTubeParseResult = YouTubeParseOk | YouTubeParseFail;

// Explicit guards: this project builds without strictNullChecks, where
// boolean-discriminated unions don't narrow on their own.
export function isParseOk(r: YouTubeParseResult): r is YouTubeParseOk {
  return r.ok === true;
}
export function isParseFail(r: YouTubeParseResult): r is YouTubeParseFail {
  return r.ok === false;
}

function fail(code: YouTubeParseErrorCode): YouTubeParseResult {
  return { ok: false, code, message: YOUTUBE_ERROR_MESSAGE[code] };
}

export function buildWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** Embed URL from an already-validated id. No autoplay, no auto-audio. */
export function buildEmbedUrl(videoId: string): string {
  if (!isValidVideoId(videoId)) throw new Error("Invalid YouTube video id");
  return `https://www.youtube.com/embed/${videoId}?rel=0&playsinline=1`;
}

/** Path prefixes that carry the video id as the next segment. */
const ID_PATH_PREFIXES = new Set(["live", "embed", "v", "shorts"]);

function hasControlChars(v: string): boolean {
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    if (c <= 0x1f || c === 0x7f) return true;
  }
  return false;
}

export function parseYouTubeUrl(input: string): YouTubeParseResult {
  const raw = (input ?? "").trim();
  if (!raw) return fail("empty");

  // Reject embed code / markup / anything containing whitespace or control chars.
  if (/[<>"'`]/.test(raw) || /\s/.test(raw) || hasControlChars(raw)) {
    return fail("html");
  }

  // Allow scheme-less pastes like "youtu.be/abc" or "www.youtube.com/watch?v=…",
  // but never guess at other schemes (javascript:, data:, ftp: …).
  let candidate = raw;
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(raw);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    // "host:port/…" without a scheme parses as a scheme; only http(s) is valid.
    if (scheme !== "http" && scheme !== "https") return fail("unsupported_protocol");
    if (!/^https?:\/\//i.test(raw)) return fail("invalid_url");
  } else {
    candidate = `https://${raw}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return fail("invalid_url");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return fail("unsupported_protocol");
  if (url.username || url.password) return fail("invalid_url");

  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return fail("unsupported_domain");
  if (url.port && url.port !== "80" && url.port !== "443") return fail("invalid_url");

  const segments = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;

  if (host === "youtu.be" || host === "www.youtu.be") {
    if (segments.length < 1) return fail("missing_video_id");
    id = segments[0];
  } else if (segments[0] === "watch") {
    id = url.searchParams.get("v");
    if (!id) return fail("missing_video_id");
  } else if (segments.length >= 1 && ID_PATH_PREFIXES.has(segments[0])) {
    if (segments.length < 2) return fail("missing_video_id");
    id = segments[1];
  } else {
    // /@channel, /channel/…, /playlist, /results, bare domain, etc.
    return fail("unsupported_path");
  }

  if (!id) return fail("missing_video_id");
  // Do not trust an extracted id just because extraction succeeded.
  if (!isValidVideoId(id)) return fail("malformed_video_id");

  return {
    ok: true,
    videoId: id,
    normalizedUrl: buildWatchUrl(id),
    embedUrl: buildEmbedUrl(id),
  };
}
