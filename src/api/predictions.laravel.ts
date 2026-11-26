import { ApiError } from "./errors";
import { http } from "./http/client";
import type { LeaderboardRow, PredictionChoice } from "./predictions.types";

// Laravel implementation of predictions. The server decides who the user is (the session), when a match closes and how
// points are awarded; `userId` is accepted for the existing call sites but is never sent.

interface PredictionDto { data: { choice: PredictionChoice } | null }

export async function getMyPrediction(matchId: string, _userId: string): Promise<PredictionChoice | null> {
  return (await http<PredictionDto>(`/matches/${matchId}/prediction`)).data?.choice ?? null;
}

/** Create or change a pick. The server rejects it (`predictions_closed`) once the match is about to start. */
export async function savePrediction(matchId: string, _userId: string, choice: PredictionChoice): Promise<void> {
  await http(`/matches/${matchId}/prediction`, { method: "PUT", body: { choice } });
}

export async function clearPrediction(matchId: string, _userId: string): Promise<void> {
  await http(`/matches/${matchId}/prediction`, { method: "DELETE" });
}

/** Predictions in the event (the count is per event on the server). */
export async function countPredictionsForMatches(matchIds: string[], eventId?: string): Promise<number> {
  if (matchIds.length === 0 || !eventId) return 0;
  return (await http<{ data: { count: number } }>(`/events/${eventId}/predictions/count`)).data.count;
}

export async function fetchEventLeaderboard(eventId: string, limit = 100): Promise<LeaderboardRow[]> {
  const rows = (await http<{ data: Array<Omit<LeaderboardRow, "event_id">> }>(`/events/${eventId}/leaderboard`, { query: { limit } })).data;
  return rows.map((r) => ({ event_id: eventId, ...r }));
}

/** Leaderboards are per event by design: there is no all-events ranking. */
export async function fetchTopPredictors<T = Record<string, unknown>>(): Promise<T[]> {
  throw new ApiError("There is no all-events leaderboard: leaderboards are per event.", { code: "not_available" });
}
