import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export type PredictionChoice = "team_a" | "team_b" | "draw";

/** The signed-in user's pick for a match, or null. */
export async function getMyPrediction(matchId: string, userId: string): Promise<PredictionChoice | null> {
  const { data, error } = await supabase
    .from("predictions").select("prediction").eq("match_id", matchId).eq("user_id", userId).maybeSingle();
  if (error) throw toApiError(error);
  return (data?.prediction as PredictionChoice | undefined) ?? null;
}

/** Create or change a pick. The server rejects it after the deadline or once the match starts. */
export async function savePrediction(matchId: string, userId: string, choice: PredictionChoice): Promise<void> {
  const { error } = await supabase
    .from("predictions")
    .upsert({ user_id: userId, match_id: matchId, prediction: choice }, { onConflict: "user_id,match_id" });
  if (error) throw toApiError(error);
}

export async function clearPrediction(matchId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("predictions").delete().eq("user_id", userId).eq("match_id", matchId);
  if (error) throw toApiError(error);
}

export async function countPredictionsForMatches(matchIds: string[]): Promise<number> {
  if (matchIds.length === 0) return 0;
  const { count, error } = await supabase
    .from("predictions").select("id", { count: "exact", head: true }).in("match_id", matchIds);
  if (error) throw toApiError(error);
  return count ?? 0;
}

export interface LeaderboardRow {
  event_id: string;
  user_id: string;
  username: string | null;
  total_points: number;
  correct_predictions: number;
}

export async function fetchEventLeaderboard(eventId: string, limit = 100): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase
    .from("event_leaderboard" as never)
    .select("event_id,user_id,username,total_points,correct_predictions")
    .eq("event_id", eventId)
    .order("total_points", { ascending: false })
    .limit(limit);
  if (error) throw toApiError(error);
  return (data as unknown as LeaderboardRow[] | null) ?? [];
}

export async function fetchTopPredictors<T = Record<string, unknown>>(limit = 5): Promise<T[]> {
  const { data, error } = await supabase
    .from("leaderboard" as never)
    .select("user_id,username,total_points")
    .order("total_points", { ascending: false })
    .limit(limit);
  if (error) throw toApiError(error);
  return (data as unknown as T[] | null) ?? [];
}
