import { ApiError } from "./errors";
import { http } from "./http/client";
import { orgFor } from "./events.laravel";

// Server-computed standings (Laravel backend only). The existing pages still compute the table in the browser from the
// event's matches with the same sport rules (src/lib/standings.ts); these calls are the authoritative version and the
// way to read standings history.

export interface ServerStandingRow {
  team_id: string; name: string; withdrawn: boolean; played: number; wins: number; draws: number; losses: number;
  points_for: number; points_against: number; diff: number; points: number; rank: number; tied: boolean;
}
export interface StandingSnapshotDto { id: string; match_id: string | null; cause: "result" | "correction" | "recalculation"; created_at: string; rows: ServerStandingRow[] }

/** Public standings of a visible event; organisation members get the same table for events that are still drafts. */
export async function fetchEventStandings(eventId: string): Promise<ServerStandingRow[]> {
  try {
    return (await http<{ data: ServerStandingRow[] }>(`/organisations/${await orgFor(eventId)}/events/${eventId}/standings`)).data;
  } catch (err) {
    if (!(err instanceof ApiError) || ![401, 403, 404].includes(err.status ?? 0) && err.code !== "no_organization") throw err;
  }
  return (await http<{ data: ServerStandingRow[] }>(`/events/${eventId}/standings`)).data;
}

export async function fetchStandingsHistory(eventId: string): Promise<StandingSnapshotDto[]> {
  return (await http<{ data: StandingSnapshotDto[] }>(`/organisations/${await orgFor(eventId)}/events/${eventId}/standings/history`)).data;
}

/** Recompute from the matches and store a new snapshot (earlier ones are kept). */
export async function recalculateStandings(eventId: string): Promise<ServerStandingRow[]> {
  return (await http<{ data: ServerStandingRow[] }>(`/organisations/${await orgFor(eventId)}/events/${eventId}/standings/recalculate`, { method: "POST" })).data;
}
