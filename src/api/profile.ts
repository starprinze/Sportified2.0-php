import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export interface PredictionHistoryRow {
  id: string;
  prediction: string;
  created_at: string;
  // Joined match, with team names. Shape matches what the Profile page renders.
  match: unknown;
}

export interface ProfileOverview {
  username: string;
  points: number;
  history: PredictionHistoryRow[];
}

export async function fetchProfileOverview(userId: string): Promise<ProfileOverview> {
  const [{ data: prof }, { data: pts }, { data: preds }] = await Promise.all([
    supabase.from("profiles").select("username").eq("user_id", userId).maybeSingle(),
    supabase.from("points").select("points").eq("user_id", userId),
    supabase
      .from("predictions")
      .select("id, prediction, created_at, match:match_id(id,event_id,result,status,score_a,score_b,team_a:team_a_id(name),team_b:team_b_id(name))")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  return {
    username: prof?.username ?? "",
    points: (pts ?? []).reduce((s: number, p: { points: number | null }) => s + (p.points ?? 0), 0),
    history: (preds as unknown as PredictionHistoryRow[]) ?? [],
  };
}

/** Empty or blank clears the display name. */
export async function saveUsername(userId: string, username: string): Promise<void> {
  const trimmed = username.trim();
  const { error } = await supabase
    .from("profiles").upsert({ user_id: userId, username: trimmed || null }, { onConflict: "user_id" });
  if (error) throw toApiError(error);
}
