import { backendFor } from "./backend";
import * as laravel from "./players.laravel";
import * as supabasePlayers from "./players.supabase";

// Players / squads. Implementation per module: VITE_API_BACKEND_PLAYERS=laravel (default supabase).

export type { PlayerInput, PlayerRow } from "./players.types";
import type { PlayerInput, PlayerRow } from "./players.types";

const impl = () => (backendFor("players") === "laravel" ? laravel : supabasePlayers);

export const listPlayers = (teamId: string): Promise<PlayerRow[]> => impl().listPlayers(teamId);
export const addPlayer = (teamId: string, eventId: string, input: PlayerInput): Promise<void> => impl().addPlayer(teamId, eventId, input);
export const updatePlayer = (playerId: string, patch: Partial<PlayerInput>): Promise<void> => impl().updatePlayer(playerId, patch);
export const deletePlayer = (playerId: string): Promise<void> => impl().deletePlayer(playerId);
