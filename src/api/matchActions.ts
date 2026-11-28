import type { MatchStatus } from "@/lib/matchLifecycle";
import * as laravel from "./matchActions.laravel";

const impl = () => laravel;

/** Set a lifecycle status or in-play phase (no score/winner change). */
export const setMatchStatus = (matchId: string, status: MatchStatus): Promise<void> => impl().setMatchStatus(matchId, status);
/** Record a walkover: the given team wins. */
export const recordWalkover = (matchId: string, winnerId: string): Promise<void> =>
  laravel.recordWalkover();
