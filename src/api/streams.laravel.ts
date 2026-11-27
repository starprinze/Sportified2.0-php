import { isParseFail, isStreamStatus, parseYouTubeUrl } from "@/lib/youtube";
import { ApiError } from "./errors";
import { http } from "./http/client";
import { orgFor as orgForEvent } from "./events.laravel";
import { StreamError, toLiveStream, type LiveStream, type SaveStreamInput } from "./streams.pure";

// Laravel implementation of stream records. The server re-validates the YouTube link, derives the event from the match,
// and rejects stale edits (409). Nothing here talks to YouTube.

interface Page<T> { data: T[] }
interface AccessDto { data: { memberships: Array<{ organisation: { id: string } }> } }

const orgOfMatch = new Map<string, string>();
const orgOfStream = new Map<string, string>();

async function firstOrg(): Promise<string> {
  const a = await http<AccessDto>("/me/access");
  const org = a.data.memberships[0]?.organisation.id;
  if (!org) throw new StreamError("permission");
  return org;
}

function toError(err: unknown): StreamError {
  if (err instanceof StreamError) return err;
  if (err instanceof ApiError) {
    if (err.status === 409) return new StreamError("conflict");
    if (err.status === 404) return new StreamError("not_found");
    if (err.status === 401 || err.status === 403) return new StreamError("permission");
    if (err.status === 422) return new StreamError("invalid", err.fieldErrors?.url?.[0] ?? "That stream isn't valid. Check the YouTube link and status.");
    if (!err.status) return new StreamError("network");
  }
  return new StreamError("unknown");
}

const parse = (rows: unknown[]): LiveStream[] => rows.map(toLiveStream).filter((s): s is LiveStream => !!s);

export async function fetchStreamForMatch(matchId: string): Promise<LiveStream | null> {
  try {
    const org = orgOfMatch.get(matchId) ?? (await firstOrg());
    const res = await http<{ data: unknown }>(`/organisations/${org}/matches/${matchId}/stream`);
    orgOfMatch.set(matchId, org);
    return toLiveStream(res.data);
  } catch (err) {
    throw toError(err);
  }
}

export async function fetchPublicStreamsForEvent(eventId: string): Promise<LiveStream[]> {
  try {
    return parse((await http<Page<unknown>>(`/events/${eventId}/streams`)).data);
  } catch (err) {
    throw toError(err);
  }
}

export async function fetchPublicStreamsForMatches(matchIds: string[]): Promise<LiveStream[]> {
  if (matchIds.length === 0) return [];
  try {
    return parse((await http<Page<unknown>>("/streams", { query: { matches: matchIds.slice(0, 100).join(",") } })).data);
  } catch (err) {
    throw toError(err);
  }
}

export async function fetchManagedStreamsForEvent(eventId: string): Promise<LiveStream[]> {
  try {
    const org = await orgForEvent(eventId);
    const list = parse((await http<Page<unknown>>(`/organisations/${org}/events/${eventId}/streams`)).data);
    list.forEach((s) => { orgOfStream.set(s.id, org); orgOfMatch.set(s.match_id, org); });
    return list;
  } catch (err) {
    throw toError(err);
  }
}

export async function saveStream(input: SaveStreamInput): Promise<LiveStream> {
  const parsed = parseYouTubeUrl(input.url);
  if (isParseFail(parsed)) throw new StreamError("invalid", parsed.message);
  if (!isStreamStatus(input.status)) throw new StreamError("invalid", "Choose a valid stream status.");
  try {
    const org = orgOfMatch.get(input.matchId) ?? (await firstOrg());
    const res = await http<{ data: unknown }>(`/organisations/${org}/matches/${input.matchId}/stream`, {
      method: "PUT",
      body: { url: parsed.normalizedUrl, status: input.status, is_enabled: input.isEnabled, expected: input.existing?.updated_at ?? null },
    });
    const saved = toLiveStream(res.data);
    if (!saved) throw new StreamError("unknown");
    orgOfMatch.set(input.matchId, org);
    orgOfStream.set(saved.id, org);
    return saved;
  } catch (err) {
    throw toError(err);
  }
}

export async function removeStream(id: string): Promise<void> {
  try {
    const org = orgOfStream.get(id) ?? (await firstOrg());
    await http(`/organisations/${org}/streams/${id}`, { method: "DELETE" });
  } catch (err) {
    throw toError(err);
  }
}
