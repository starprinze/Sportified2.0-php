import { backendFor } from "./backend";
import * as laravel from "./predictions.laravel";
import * as supabasePredictions from "./predictions.supabase";
import type { LeaderboardRow, PredictionChoice } from "./predictions.types";

// Predictions. Implementation per module: VITE_API_BACKEND_PREDICTIONS=laravel (default supabase).

export type { LeaderboardRow, PredictionChoice } from "./predictions.types";

const impl = () => (backendFor("predictions") === "laravel" ? laravel : supabasePredictions);

/** The signed-in user's pick for a match, or null. */
export const getMyPrediction = (matchId: string, userId: string): Promise<PredictionChoice | null> => impl().getMyPrediction(matchId, userId);
/** Create or change a pick. The server rejects it after the deadline or once the match starts. */
export const savePrediction = (matchId: string, userId: string, choice: PredictionChoice): Promise<void> => impl().savePrediction(matchId, userId, choice);
export const clearPrediction = (matchId: string, userId: string): Promise<void> => impl().clearPrediction(matchId, userId);
export const countPredictionsForMatches = (matchIds: string[], eventId?: string): Promise<number> => impl().countPredictionsForMatches(matchIds, eventId);
export const fetchEventLeaderboard = (eventId: string, limit = 100): Promise<LeaderboardRow[]> => impl().fetchEventLeaderboard(eventId, limit);
export const fetchTopPredictors = <T = Record<string, unknown>>(limit = 5): Promise<T[]> => impl().fetchTopPredictors<T>(limit);
