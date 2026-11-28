import * as laravel from "./fixtures.laravel";
import type { FixtureDetails, FixtureFormat } from "./fixtures.pure";

// Fixture engine. The server owns generation, scoring and winner advancement.

export * from "./fixtures.pure";

export const generateFixtures = (eventId: string, teamIds: string[], format: FixtureFormat = "single_elim"): Promise<void> =>
  laravel.generateFixtures(eventId, teamIds, format);
export const resetFixtures = (eventId: string): Promise<void> => laravel.resetFixtures(eventId);
export const submitScore = (matchId: string, a: number, b: number): Promise<void> => laravel.submitScore(matchId, a, b);
export const startMatch = (matchId: string): Promise<void> => laravel.startMatch(matchId);
export const reopenMatch = (matchId: string): Promise<void> => laravel.reopenMatch();
export const finishMatch = (matchId: string, a?: number, b?: number): Promise<void> => laravel.finishMatch(matchId, a, b);
export const cancelMatch = (matchId: string): Promise<void> => laravel.cancelMatch(matchId);
export const createManualMatch = (eventId: string, details: FixtureDetails = {}): Promise<void> =>
  laravel.createManualMatch(eventId, details);
export const updateFixture = (matchId: string, details: FixtureDetails): Promise<void> => laravel.updateFixture(matchId, details);
export const swapHomeAway = (matchId: string): Promise<void> => laravel.swapHomeAway();
export const deleteFixture = (matchId: string): Promise<void> => laravel.deleteFixture(matchId);
export const setFixtureLock = (matchId: string, locked: boolean): Promise<void> => laravel.setFixtureLock(matchId, locked);
export const generateNextSwissRound = (eventId: string): Promise<unknown> => laravel.generateNextSwissRound();
export const advanceWinner = laravel.advanceWinner;
export const dropLoser = laravel.dropLoser;
