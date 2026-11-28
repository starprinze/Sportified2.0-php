import * as laravel from "./players.laravel";

// Players / squads.

export type { PlayerInput, PlayerRow } from "./players.types";
import type { PlayerInput, PlayerRow } from "./players.types";

const impl = () => laravel;

export const listPlayers = (teamId: string): Promise<PlayerRow[]> => impl().listPlayers(teamId);
export const addPlayer = (teamId: string, eventId: string, input: PlayerInput): Promise<void> => impl().addPlayer(teamId, eventId, input);
export const updatePlayer = (playerId: string, patch: Partial<PlayerInput>): Promise<void> => impl().updatePlayer(playerId, patch);
export const deletePlayer = (playerId: string): Promise<void> => impl().deletePlayer(playerId);
