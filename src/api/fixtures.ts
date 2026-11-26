import { backendFor } from "./backend";
import * as laravel from "./fixtures.laravel";
import * as supabaseFixtures from "./fixtures.supabase";
import type { FixtureDetails, FixtureFormat } from "./fixtures.pure";

// Fixture engine. Implementation per module: VITE_API_BACKEND_FIXTURES=laravel (default supabase).
// On Laravel the server owns generation, scoring and winner advancement.

export * from "./fixtures.pure";

const onLaravel = () => backendFor("fixtures") === "laravel";

export const generateFixtures = (eventId: string, teamIds: string[], format: FixtureFormat = "single_elim"): Promise<void> =>
  onLaravel() ? laravel.generateFixtures(eventId, teamIds, format) : supabaseFixtures.generateFixtures(eventId, teamIds, format);
export const resetFixtures = (eventId: string): Promise<void> => (onLaravel() ? laravel.resetFixtures(eventId) : supabaseFixtures.resetFixtures(eventId));
export const submitScore = (matchId: string, a: number, b: number): Promise<void> => (onLaravel() ? laravel.submitScore(matchId, a, b) : supabaseFixtures.submitScore(matchId, a, b));
export const startMatch = (matchId: string): Promise<void> => (onLaravel() ? laravel.startMatch(matchId) : supabaseFixtures.startMatch(matchId));
export const reopenMatch = (matchId: string): Promise<void> => (onLaravel() ? laravel.reopenMatch() : supabaseFixtures.reopenMatch(matchId));
export const finishMatch = (matchId: string, a?: number, b?: number): Promise<void> => (onLaravel() ? laravel.finishMatch(matchId, a, b) : supabaseFixtures.finishMatch(matchId, a, b));
export const cancelMatch = (matchId: string): Promise<void> => (onLaravel() ? laravel.cancelMatch(matchId) : supabaseFixtures.cancelMatch(matchId));
export const createManualMatch = (eventId: string, details: FixtureDetails = {}): Promise<void> =>
  onLaravel() ? laravel.createManualMatch(eventId, details) : supabaseFixtures.createManualMatch(eventId, details);
export const updateFixture = (matchId: string, details: FixtureDetails): Promise<void> => (onLaravel() ? laravel.updateFixture(matchId, details) : supabaseFixtures.updateFixture(matchId, details));
export const swapHomeAway = (matchId: string): Promise<void> => (onLaravel() ? laravel.swapHomeAway() : supabaseFixtures.swapHomeAway(matchId));
export const deleteFixture = (matchId: string): Promise<void> => (onLaravel() ? laravel.deleteFixture(matchId) : supabaseFixtures.deleteFixture(matchId));
export const setFixtureLock = (matchId: string, locked: boolean): Promise<void> => (onLaravel() ? laravel.setFixtureLock(matchId, locked) : supabaseFixtures.setFixtureLock(matchId, locked));
export const generateNextSwissRound = (eventId: string): Promise<unknown> => (onLaravel() ? laravel.generateNextSwissRound() : supabaseFixtures.generateNextSwissRound(eventId));
export const advanceWinner = supabaseFixtures.advanceWinner;
export const dropLoser = supabaseFixtures.dropLoser;
