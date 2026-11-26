import { ApiError } from "./errors";
import { http } from "./http/client";
import { orgFor as orgForEvent } from "./events.laravel";
import { orgForMatch, orgMatchesOfEvent, toRow, uiStatus, type MatchDto, type Page } from "./matches.laravel.shared";

// Laravel implementation of the matches contract. Public pages read the public endpoints (visible events only);
// the live-control and fixture screens read the organisation's own endpoints.

const publicList = async (query: Record<string, string | number>) => (await http<Page<MatchDto>>("/matches", { query })).data;
const brief = (m: MatchDto) => ({ id: m.id, event_id: m.event_id, round: m.round, match_number: m.match_number, status: uiStatus(m), score_a: m.score_a, score_b: m.score_b, prediction_deadline: m.prediction_deadline, team_a: { name: m.team_a?.name ?? null }, team_b: { name: m.team_b?.name ?? null } });

export async function listFixtures<T = Record<string, unknown>>(limit = 24): Promise<T[]> {
  return (await publicList({ status: "upcoming", limit })).map(brief) as unknown as T[];
}

export async function listPublicMatches<T = Record<string, unknown>>(limit = 36): Promise<T[]> {
  return (await publicList({ limit })).map(brief) as unknown as T[];
}

/** Every match of an event. Organisation members get their own (draft events included); everyone else the public view. */
export async function fetchEventMatches<T = Record<string, unknown>>(eventId: string): Promise<T[]> {
  try {
    return (await orgMatchesOfEvent(eventId)).map(toRow) as unknown as T[];
  } catch (err) {
    if (!(err instanceof ApiError) || ![401, 403, 404].includes(err.status ?? 0) && err.code !== "no_organization") throw err;
  }
  return (await http<Page<MatchDto>>(`/events/${eventId}/matches`)).data.map(toRow) as unknown as T[];
}

export async function listLiveMatchIds(limit = 200): Promise<string[]> {
  return (await publicList({ status: "live", limit })).map((m) => m.id);
}

export async function setMatchSummary(matchId: string, summary: string | null): Promise<void> {
  await http(`/organisations/${await orgForMatch(matchId)}/matches/${matchId}`, { method: "PATCH", body: { summary } });
}

export async function setPredictionDeadline(matchId: string, iso: string | null): Promise<void> {
  await http(`/organisations/${await orgForMatch(matchId)}/matches/${matchId}`, { method: "PATCH", body: { prediction_deadline: iso } });
}

export async function fetchLiveControlMatches<T = Record<string, unknown>>(eventId: string): Promise<T[]> {
  return (await orgMatchesOfEvent(eventId)).map(toRow) as unknown as T[];
}

/** Running score only. It never finishes the match: that is `completeMatch`. */
export async function updateMatchScore(matchId: string, patch: { score_a: number | null; score_b: number | null; winner_id?: string | null }): Promise<void> {
  await http(`/organisations/${await orgForMatch(matchId)}/matches/${matchId}/score`, { method: "PUT", body: { score_a: patch.score_a ?? 0, score_b: patch.score_b ?? 0 } });
}

/** Explicit Finish Match. The server derives the winner from the score; `winnerId` only settles a tie (e.g. penalties). */
export async function completeMatch(matchId: string, winnerId: string | null): Promise<void> {
  await http(`/organisations/${await orgForMatch(matchId)}/matches/${matchId}/finish`, { method: "POST", body: { winner: winnerId } });
}

export { orgForEvent };
