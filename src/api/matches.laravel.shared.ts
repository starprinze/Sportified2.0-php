import { ApiError } from "./errors";
import { http, httpData } from "./http/client";
import { orgFor as orgForEvent } from "./events.laravel";

// Shared pieces of the Laravel matches / fixtures / match-actions adapters.

export interface MatchDto {
  id: string; event_id: string; bracket: string; round: number; match_number: number;
  team_a: { id: string; name: string | null } | null; team_b: { id: string; name: string | null } | null;
  score_a: number | null; score_b: number | null; status: "upcoming" | "live" | "finished" | "cancelled"; outcome: string | null;
  winner_id: string | null; scheduled_at: string | null; venue: string | null; finished_at: string | null; cancel_reason: string | null;
  phase: string | null; summary: string | null; prediction_deadline: string | null; locked?: boolean;
}
export interface Page<T> { data: T[] }

const orgOfMatch = new Map<string, string>();
export const rememberOrg = (list: MatchDto[], org: string) => list.forEach((m) => orgOfMatch.set(m.id, org));

export async function orgForMatch(matchId: string): Promise<string> {
  const known = orgOfMatch.get(matchId);
  if (known) return known;
  const a = await httpData<{ memberships: Array<{ organisation: { id: string } }> }>("/me/access");
  const org = a.memberships[0]?.organisation.id;
  if (!org) throw new ApiError("You are not a member of an organization.", { code: "no_organization" });
  return org;
}

export async function orgMatchesOfEvent(eventId: string): Promise<MatchDto[]> {
  const org = await orgForEvent(eventId);
  const list = (await http<Page<MatchDto>>(`/organisations/${org}/events/${eventId}/matches`)).data;
  rememberOrg(list, org);
  return list;
}

export const notAvailable = (what: string): never => {
  throw new ApiError(`${what} is not available yet.`, { code: "not_available" });
};

/** UI status vocabulary: pending / live (or its phase) / completed / cancelled. */
export const uiStatus = (m: MatchDto): string => (m.status === "upcoming" ? "pending" : m.status === "finished" ? "completed" : m.status === "live" && m.phase ? m.phase : m.status);

/** Row shape the pages already read (the old `matches` rows with joined teams). */
export const toRow = (m: MatchDto) => ({
  ...m, status: uiStatus(m), team_a_id: m.team_a?.id ?? null, team_b_id: m.team_b?.id ?? null,
  winner: m.winner_id ? { id: m.winner_id, name: [m.team_a, m.team_b].find((t) => t?.id === m.winner_id)?.name ?? null } : null,
  result: m.outcome,
});
