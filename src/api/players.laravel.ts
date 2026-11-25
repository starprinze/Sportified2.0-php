import { http } from "./http/client";
import type { PlayerInput, PlayerRow } from "./players.types";

// Laravel implementation of players. A UI "team" is an event entry; a roster row is a player's place on it for that event.

interface RosterDto { id: string; team_id: string; event_id: string; name: string; jersey_number: number | null; position: string | null; photo_url: string | null; is_captain: boolean }
interface Page<T> { data: T[] }
interface AccessDto { data: { memberships: Array<{ organisation: { id: string } }> } }

const orgOfEntry = new Map<string, string>();
const orgOfRow = new Map<string, string>();

async function firstOrg(): Promise<string> {
  const a = await http<AccessDto>("/me/access");
  const org = a.data.memberships[0]?.organisation.id;
  if (!org) throw new Error("You are not a member of an organization.");
  return org;
}

export async function listPlayers(teamId: string): Promise<PlayerRow[]> {
  const org = orgOfEntry.get(teamId) ?? (await firstOrg());
  orgOfEntry.set(teamId, org);
  const rows = (await http<Page<RosterDto>>(`/organisations/${org}/entries/${teamId}/roster`)).data;
  rows.forEach((r) => orgOfRow.set(r.id, org));
  return rows as PlayerRow[];
}

export async function addPlayer(teamId: string, _eventId: string, input: PlayerInput): Promise<void> {
  const org = orgOfEntry.get(teamId) ?? (await firstOrg());
  await http(`/organisations/${org}/entries/${teamId}/roster`, {
    method: "POST",
    body: { name: input.name.trim(), jersey_number: input.jersey_number ?? null, position: input.position ?? null, photo_url: input.photo_url ?? null, is_captain: input.is_captain ?? false },
  });
}

export async function updatePlayer(playerId: string, patch: Partial<PlayerInput>): Promise<void> {
  const org = orgOfRow.get(playerId) ?? (await firstOrg());
  await http(`/organisations/${org}/roster/${playerId}`, { method: "PATCH", body: patch });
}

export async function deletePlayer(playerId: string): Promise<void> {
  const org = orgOfRow.get(playerId) ?? (await firstOrg());
  await http(`/organisations/${org}/roster/${playerId}`, { method: "DELETE" });
}
