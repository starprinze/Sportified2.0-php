import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export interface TeamProfileData<TTeam, TEvent, TMatch> {
  team: TTeam;
  event: TEvent | null;
  canManage: boolean;
  /** Every team with the same name (identity across events), including this one. */
  sameNameTeams: TTeam[];
  /** Completed matches involving any of those teams. */
  history: TMatch[];
  eventsById: Record<string, TEvent>;
  /** Same-name teams plus opponents, by id. */
  teamsById: Record<string, TTeam>;
}

/** Everything the team page shows. Null when the team does not exist. */
export async function fetchTeamProfile<TTeam extends { id: string } = { id: string }, TEvent extends { id: string } = { id: string }, TMatch = Record<string, unknown>>(
  teamId: string,
): Promise<TeamProfileData<TTeam, TEvent, TMatch> | null> {
  const { data: t, error } = await supabase.from("teams").select("*").eq("id", teamId).maybeSingle();
  if (error) throw toApiError(error);
  if (!t) return null;
  const team = t as unknown as TTeam;
  const eventId = (t as { event_id: string }).event_id;
  const teamName = (t as { name: string }).name;

  const { data: ev } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle();
  const { data: canMng } = await supabase.rpc("can_manage_event", { _event_id: eventId });

  const { data: same } = await supabase.from("teams").select("*").ilike("name", teamName);
  const sameNameTeams = (same as unknown as TTeam[] | null) ?? [];
  const teamIds = sameNameTeams.map((x) => (x as { id: string }).id);

  const result: TeamProfileData<TTeam, TEvent, TMatch> = {
    team,
    event: (ev as unknown as TEvent | null) ?? null,
    canManage: !!canMng,
    sameNameTeams,
    history: [],
    eventsById: {},
    teamsById: Object.fromEntries(sameNameTeams.map((x) => [(x as { id: string }).id, x])),
  };
  if (teamIds.length === 0) return result;

  const { data: ms } = await supabase
    .from("matches").select("*")
    .or(teamIds.map((tid) => `team_a_id.eq.${tid},team_b_id.eq.${tid}`).join(","))
    .eq("status", "completed");
  const history = (ms as unknown as Array<TMatch & { event_id: string; team_a_id: string | null; team_b_id: string | null }> | null) ?? [];
  result.history = history;

  const eventIds = Array.from(new Set(history.map((m) => m.event_id)));
  if (eventIds.length) {
    const { data: evs } = await supabase.from("events").select("*").in("id", eventIds);
    result.eventsById = Object.fromEntries(((evs as unknown as Array<TEvent & { id: string }>) ?? []).map((e) => [e.id, e]));
  }

  const opponentIds = Array.from(new Set(
    history.flatMap((m) => [m.team_a_id, m.team_b_id]).filter((x): x is string => !!x && !teamIds.includes(x)),
  ));
  if (opponentIds.length) {
    const { data: opps } = await supabase.from("teams").select("*").in("id", opponentIds);
    for (const o of (opps as unknown as TTeam[] | null) ?? []) result.teamsById[(o as { id: string }).id] = o;
  }
  return result;
}

// ---------------------------------------------------------------- management ----

export async function listEventTeams<T = Record<string, unknown>>(eventId: string): Promise<T[]> {
  const { data, error } = await supabase.from("teams").select("*").eq("event_id", eventId).order("created_at");
  if (error) throw toApiError(error);
  return (data as T[] | null) ?? [];
}

export async function addTeam(input: { eventId: string; name: string; captain: string; department: string }): Promise<void> {
  const { error } = await supabase
    .from("teams").insert({ event_id: input.eventId, name: input.name, captain: input.captain, department: input.department });
  if (error) throw toApiError(error);
}

export async function removeTeam(id: string): Promise<void> {
  const { error } = await supabase.from("teams").delete().eq("id", id);
  if (error) throw toApiError(error);
}

export interface TeamPatch { name: string; captain: string; department: string; roster: string | null; logo_url: string | null }

export async function updateTeam(id: string, patch: TeamPatch): Promise<void> {
  const { error } = await supabase.from("teams").update(patch).eq("id", id);
  if (error) throw toApiError(error);
}

/** Uploads a team logo and returns its public URL. */
export async function uploadTeamLogo(teamId: string, file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
  const path = `${teamId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("team-logos").upload(path, file, { upsert: true, cacheControl: "3600" });
  if (error) throw toApiError(error, "Upload failed");
  return supabase.storage.from("team-logos").getPublicUrl(path).data.publicUrl;
}

export async function listEventTeamNames<T = { id: string; name: string }>(eventId: string): Promise<T[]> {
  const { data, error } = await supabase.from("teams").select("id,name").eq("event_id", eventId).order("name");
  if (error) throw toApiError(error);
  return (data as T[] | null) ?? [];
}

export async function listEventTeamIds(eventId: string): Promise<string[]> {
  const { data, error } = await supabase.from("teams").select("id").eq("event_id", eventId);
  if (error) throw toApiError(error);
  return ((data ?? []) as Array<{ id: string }>).map((t) => t.id);
}
