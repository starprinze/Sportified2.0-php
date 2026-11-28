import { http } from "./http/client";
import { orgForMatch } from "./matches.laravel.shared";
import type { ReactionRow } from "./engagement.types";

// Commentary and anonymous emoji reactions. Reads and reactions are public endpoints; writing commentary needs the
// organisation's commentary permission, which the server checks.

export async function listReactions(matchId: string): Promise<ReactionRow[]> {
  return (await http<{ data: ReactionRow[] }>(`/matches/${matchId}/reactions`)).data;
}

export async function addReaction(matchId: string, emoji: string, clientId: string): Promise<void> {
  await http(`/matches/${matchId}/reactions`, { method: "POST", body: { emoji, client_id: clientId } });
}

export async function listCommentary<T = Record<string, unknown>>(matchId: string): Promise<T[]> {
  return (await http<{ data: T[] }>(`/matches/${matchId}/commentary`)).data;
}

export async function addCommentary(input: { matchId: string; body: string; minute: number | null; eventType: string }): Promise<void> {
  await http(`/organisations/${await orgForMatch(input.matchId)}/matches/${input.matchId}/commentary`, { method: "POST", body: { body: input.body, minute: input.minute, event_type: input.eventType } });
}

export async function deleteCommentary(id: string, matchId?: string): Promise<void> {
  const org = await orgForMatch(matchId ?? "");
  await http(`/organisations/${org}/commentary/${id}`, { method: "DELETE" });
}
