import type { MatchStatus } from "@/lib/matchLifecycle";
import { backendFor } from "./backend";
import * as laravel from "./matchActions.laravel";
import * as supabaseActions from "./matchActions.supabase";

const impl = () => (backendFor("matches") === "laravel" ? laravel : supabaseActions);

/** Set a lifecycle status or in-play phase (no score/winner change). */
export const setMatchStatus = (matchId: string, status: MatchStatus): Promise<void> => impl().setMatchStatus(matchId, status);
/** Record a walkover: the given team wins. */
export const recordWalkover = (matchId: string, winnerId: string): Promise<void> =>
  backendFor("matches") === "laravel" ? laravel.recordWalkover() : supabaseActions.recordWalkover(matchId, winnerId);
