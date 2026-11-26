import { supabase } from "@/integrations/supabase/client";
import type { MatchStatus } from "@/lib/matchLifecycle";

/** Set an arbitrary lifecycle status (no score/winner change). */
export async function setMatchStatus(matchId: string, status: MatchStatus) {
  const { error } = await supabase.from("matches").update({ status }).eq("id", matchId);
  if (error) throw error;
}

/**
 * Record a walkover: the given team wins, scores are cleared, match completed.
 */
export async function recordWalkover(matchId: string, winnerId: string) {
  const { error } = await supabase
    .from("matches")
    .update({ status: "walkover", winner_id: winnerId })
    .eq("id", matchId);
  if (error) throw error;
}
