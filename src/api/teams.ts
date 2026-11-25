import { backendFor } from "./backend";
import * as laravel from "./teams.laravel";
import * as supabaseTeams from "./teams.supabase";
import type { TeamPatch, TeamProfileData } from "./teams.types";

// Teams. Implementation per module: VITE_API_BACKEND_TEAMS=laravel (default supabase).
// On the Laravel backend a "team" in the UI is a team's entry in one event; its id is the entry id.

export type { TeamPatch, TeamProfileData } from "./teams.types";

const impl = () => (backendFor("teams") === "laravel" ? laravel : supabaseTeams);

/** Everything the team page shows. Null when the team does not exist. */
export const fetchTeamProfile = <TTeam extends { id: string } = { id: string }, TEvent extends { id: string } = { id: string }, TMatch = Record<string, unknown>>(
  teamId: string,
): Promise<TeamProfileData<TTeam, TEvent, TMatch> | null> => impl().fetchTeamProfile<TTeam, TEvent, TMatch>(teamId);
export const listEventTeams = <T = Record<string, unknown>>(eventId: string): Promise<T[]> => impl().listEventTeams<T>(eventId);
export const addTeam = (input: { eventId: string; name: string; captain: string; department: string }): Promise<void> => impl().addTeam(input);
export const removeTeam = (id: string): Promise<void> => impl().removeTeam(id);
export const updateTeam = (id: string, patch: TeamPatch): Promise<void> => impl().updateTeam(id, patch);
/** Uploads a team logo and returns its public URL. */
export const uploadTeamLogo = (teamId: string, file: File): Promise<string> => impl().uploadTeamLogo(teamId, file);
export const listEventTeamNames = <T = { id: string; name: string }>(eventId: string): Promise<T[]> => impl().listEventTeamNames<T>(eventId);
export const listEventTeamIds = (eventId: string): Promise<string[]> => impl().listEventTeamIds(eventId);
