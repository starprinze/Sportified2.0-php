import { backendFor } from "./backend";
import * as laravel from "./matches.laravel";
import * as supabaseMatches from "./matches.supabase";

// Matches (reads, live scoring, recaps). Implementation per module: VITE_API_BACKEND_MATCHES=laravel (default supabase).

const impl = () => (backendFor("matches") === "laravel" ? laravel : supabaseMatches);

/** Next fixtures by prediction deadline (public Fixtures page). */
export const listFixtures = <T = Record<string, unknown>>(limit = 24): Promise<T[]> => impl().listFixtures<T>(limit);
/** Live, upcoming and finished matches for the public Matches page. */
export const listPublicMatches = <T = Record<string, unknown>>(limit = 36): Promise<T[]> => impl().listPublicMatches<T>(limit);
/** Every match of an event with team details, in bracket order. */
export const fetchEventMatches = <T = Record<string, unknown>>(eventId: string): Promise<T[]> => impl().fetchEventMatches<T>(eventId);
/** Ids of matches currently live (status, not stream state). */
export const listLiveMatchIds = (limit = 200): Promise<string[]> => impl().listLiveMatchIds(limit);
/** Saves (or clears, with null) the written recap of a match. */
export const setMatchSummary = (matchId: string, summary: string | null): Promise<void> => impl().setMatchSummary(matchId, summary);
/** Sets (or clears, with null) when predictions close for a match. ISO timestamp. */
export const setPredictionDeadline = (matchId: string, iso: string | null): Promise<void> => impl().setPredictionDeadline(matchId, iso);
/** Matches of an event with the fields the live-control screen needs, in bracket order. */
export const fetchLiveControlMatches = <T = Record<string, unknown>>(eventId: string): Promise<T[]> => impl().fetchLiveControlMatches<T>(eventId);
/** Updates the running score. It never finishes the match. */
export const updateMatchScore = (matchId: string, patch: { score_a: number | null; score_b: number | null; winner_id?: string | null }): Promise<void> => impl().updateMatchScore(matchId, patch);
/** Marks a match completed (explicit Finish Match). */
export const completeMatch = (matchId: string, winnerId: string | null): Promise<void> => impl().completeMatch(matchId, winnerId);
