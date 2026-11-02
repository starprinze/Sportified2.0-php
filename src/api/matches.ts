import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

const rows = <T>(data: unknown): T[] => (data as T[] | null) ?? [];

/** Next fixtures by prediction deadline (public Fixtures page). */
export async function listFixtures<T = Record<string, unknown>>(limit = 24): Promise<T[]> {
  const { data, error } = await supabase
    .from("matches")
    .select("id,event_id,round,match_number,status,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)")
    .order("prediction_deadline", { ascending: true, nullsFirst: false })
    .limit(limit);
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** Live, upcoming and finished matches for the public Matches page. */
export async function listPublicMatches<T = Record<string, unknown>>(limit = 36): Promise<T[]> {
  const { data, error } = await supabase
    .from("matches")
    .select("id,event_id,round,match_number,status,score_a,score_b,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)")
    .in("status", ["live", "pending", "completed"])
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** Every match of an event with team details, in bracket order. */
export async function fetchEventMatches<T = Record<string, unknown>>(eventId: string): Promise<T[]> {
  const { data, error } = await supabase
    .from("matches")
    .select("*, team_a:team_a_id(id,name,department), team_b:team_b_id(id,name,department), winner:winner_id(id,name)")
    .eq("event_id", eventId)
    .order("round")
    .order("match_number");
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** Ids of matches currently live (status, not stream state). */
export async function listLiveMatchIds(limit = 200): Promise<string[]> {
  const { data, error } = await supabase.from("matches").select("id").eq("status", "live").limit(limit);
  if (error) throw toApiError(error);
  return rows<{ id: string }>(data).map((r) => r.id);
}

/** Saves (or clears, with null) the written recap of a match. */
export async function setMatchSummary(matchId: string, summary: string | null): Promise<void> {
  const { error } = await supabase.from("matches").update({ summary }).eq("id", matchId);
  if (error) throw toApiError(error);
}

/** Sets (or clears, with null) when predictions close for a match. ISO timestamp. */
export async function setPredictionDeadline(matchId: string, iso: string | null): Promise<void> {
  const { error } = await supabase.from("matches").update({ prediction_deadline: iso }).eq("id", matchId);
  if (error) throw toApiError(error);
}

/** Matches of an event with the fields the live-control screen needs, in bracket order. */
export async function fetchLiveControlMatches<T = Record<string, unknown>>(eventId: string): Promise<T[]> {
  const { data, error } = await supabase
    .from("matches")
    .select("id,round,match_number,status,score_a,score_b,team_a:team_a_id(id,name),team_b:team_b_id(id,name)")
    .eq("event_id", eventId)
    .order("round")
    .order("match_number");
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** Updates the running score. winner_id is only sent for a finished match. */
export async function updateMatchScore(
  matchId: string,
  patch: { score_a: number | null; score_b: number | null; winner_id?: string | null },
): Promise<void> {
  const { error } = await supabase.from("matches").update(patch).eq("id", matchId);
  if (error) throw toApiError(error);
}

/** Marks a match completed with its winner (null for a draw). */
export async function completeMatch(matchId: string, winnerId: string | null): Promise<void> {
  const { error } = await supabase.from("matches").update({ status: "completed", winner_id: winnerId }).eq("id", matchId);
  if (error) throw toApiError(error);
}
