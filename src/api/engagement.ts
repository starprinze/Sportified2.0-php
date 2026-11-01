import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

// Match reactions (anonymous emoji) and live commentary.

export interface ReactionRow { emoji: string; client_id: string }

export async function listReactions(matchId: string): Promise<ReactionRow[]> {
  const { data, error } = await supabase.from("match_reactions").select("emoji,client_id").eq("match_id", matchId);
  if (error) throw toApiError(error);
  return (data as ReactionRow[] | null) ?? [];
}

export async function addReaction(matchId: string, emoji: string, clientId: string): Promise<void> {
  const { error } = await supabase.from("match_reactions").insert({ match_id: matchId, emoji, client_id: clientId });
  if (error) throw toApiError(error);
}

export async function listCommentary<T = Record<string, unknown>>(matchId: string): Promise<T[]> {
  const { data, error } = await supabase
    .from("match_events").select("*").eq("match_id", matchId).order("created_at", { ascending: true });
  if (error) throw toApiError(error);
  return (data as T[] | null) ?? [];
}

export async function addCommentary(input: { matchId: string; body: string; minute: number | null; eventType: string }): Promise<void> {
  const { error } = await supabase
    .from("match_events")
    .insert({ match_id: input.matchId, body: input.body, minute: input.minute, event_type: input.eventType });
  if (error) throw toApiError(error);
}

export async function deleteCommentary(id: string): Promise<void> {
  const { error } = await supabase.from("match_events").delete().eq("id", id);
  if (error) throw toApiError(error);
}
