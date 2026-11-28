import { ApiError } from "./errors";
import { http, httpData } from "./http/client";
import { canManageEvent } from "./access.laravel";
import { orgFor as orgForEvent } from "./events.laravel";
import type { TeamPatch, TeamProfileData } from "./teams.types";

// Laravel implementation of the teams contract. The UI's "team" is the team's entry in one event (id = entry id).
// Teams are never merged by name: a same-name team returns 409 `possible_duplicate`, surfaced to the organiser as an error.

interface EntryDto {
  id: string; event_id: string; team_id: string; name: string; captain: string | null; department: string | null; logo_url: string | null;
  roster_notes: string | null; status: string; created_at?: string;
}
interface PublicEntryDto { id: string; event_id: string; name: string; captain: string | null; department: string | null; logo_url: string | null; status: string }
interface Page<T> { data: T[] }

/** Entry id -> organisation id, learned from listings, so writes that only get an entry id can address it. */
const orgOfEntry = new Map<string, string>();
/** Entry id -> the organisation's team identity id (department and logo live there). */
const teamOfEntry = new Map<string, string>();

interface AccessDto { memberships: Array<{ organisation: { id: string } }> }

async function orgForEntry(entryId: string): Promise<string> {
  const known = orgOfEntry.get(entryId);
  if (known) return known;
  const org = (await httpData<AccessDto>("/me/access")).memberships[0]?.organisation.id;
  if (!org) throw new ApiError("You are not a member of an organization.", { code: "no_organization" });
  return org;
}

/** Same row shape the pages already read (the original `teams` rows): roster text lives in `roster`. */
const toRow = (e: EntryDto) => ({ id: e.id, event_id: e.event_id, name: e.name, captain: e.captain ?? "", department: e.department ?? "", roster: e.roster_notes, logo_url: e.logo_url, created_at: e.created_at });

async function entriesOf(eventId: string): Promise<EntryDto[]> {
  const org = await orgForEvent(eventId);
  const list = (await http<Page<EntryDto>>(`/organisations/${org}/events/${eventId}/entries`)).data;
  list.forEach((e) => { orgOfEntry.set(e.id, org); teamOfEntry.set(e.id, e.team_id); });
  return list;
}

export async function fetchTeamProfile<TTeam extends { id: string } = { id: string }, TEvent extends { id: string } = { id: string }, TMatch = Record<string, unknown>>(
  teamId: string,
): Promise<TeamProfileData<TTeam, TEvent, TMatch> | null> {
  let dto: { team: PublicEntryDto; event: TEvent; appearances: Array<{ id: string; name: string; event: TEvent }> };
  try {
    dto = await httpData(`/teams/${teamId}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
  const asTeam = (t: PublicEntryDto) => ({ id: t.id, event_id: t.event_id, name: t.name, captain: t.captain ?? "", department: t.department ?? "", logo_url: t.logo_url }) as unknown as TTeam;
  const team = asTeam(dto.team);
  const others = dto.appearances.map((a) => ({ id: a.id, event_id: a.event.id, name: a.name, captain: "", department: "", logo_url: null }) as unknown as TTeam);
  const sameNameTeams = [team, ...others];
  const canManage = await canManageEvent(dto.event.id).catch(() => false);
  return {
    team, event: dto.event, canManage, sameNameTeams,
    history: [], // match history arrives with Stage 6 (fixtures and results)
    eventsById: Object.fromEntries(dto.appearances.map((a) => [a.event.id, a.event])),
    teamsById: Object.fromEntries(sameNameTeams.map((t) => [t.id, t])),
  };
}

export async function listEventTeams<T = Record<string, unknown>>(eventId: string): Promise<T[]> {
  return (await entriesOf(eventId)).map(toRow) as unknown as T[];
}

export async function addTeam(input: { eventId: string; name: string; captain: string; department: string }): Promise<void> {
  const org = await orgForEvent(input.eventId);
  await http(`/organisations/${org}/events/${input.eventId}/entries`, { method: "POST", body: { name: input.name, captain: input.captain || null, department: input.department || null } });
}

export async function removeTeam(id: string): Promise<void> {
  await http(`/organisations/${await orgForEntry(id)}/entries/${id}`, { method: "DELETE" });
}

export async function updateTeam(id: string, patch: TeamPatch): Promise<void> {
  const org = await orgForEntry(id);
  await http(`/organisations/${org}/entries/${id}`, { method: "PATCH", body: { name: patch.name, captain: patch.captain || null, roster_notes: patch.roster } });
  // Department and logo belong to the organisation's team identity, not to one event's entry.
  const teamId = teamOfEntry.get(id);
  if (teamId) await http(`/organisations/${org}/teams/${teamId}`, { method: "PATCH", body: { department: patch.department || null, logo_url: patch.logo_url } });
}

export async function uploadTeamLogo(): Promise<string> {
  throw new ApiError("Logo upload arrives with the media service (Stage 10).", { code: "not_available" });
}

export async function listEventTeamNames<T = { id: string; name: string }>(eventId: string): Promise<T[]> {
  return (await entriesOf(eventId)).map((e) => ({ id: e.id, name: e.name })) as unknown as T[];
}

export async function listEventTeamIds(eventId: string): Promise<string[]> {
  return (await entriesOf(eventId)).map((e) => e.id);
}
