import { backendFor } from "./backend";
import * as laravel from "./streams.laravel";
import * as supabaseStreams from "./streams.supabase";
import type { LiveStream, SaveStreamInput } from "./streams.pure";

// Live-stream records (an embedded YouTube video per match; the status is set by an organiser, never read from YouTube).
// Implementation per module: VITE_API_BACKEND_STREAMS=laravel (default supabase).

export * from "./streams.pure";

const impl = () => (backendFor("streams") === "laravel" ? laravel : supabaseStreams);

export const fetchStreamForMatch = (matchId: string): Promise<LiveStream | null> => impl().fetchStreamForMatch(matchId);
export const fetchPublicStreamsForEvent = (eventId: string): Promise<LiveStream[]> => impl().fetchPublicStreamsForEvent(eventId);
export const fetchPublicStreamsForMatches = (matchIds: string[]): Promise<LiveStream[]> => impl().fetchPublicStreamsForMatches(matchIds);
export const fetchManagedStreamsForEvent = (eventId: string): Promise<LiveStream[]> => impl().fetchManagedStreamsForEvent(eventId);
export const saveStream = (input: SaveStreamInput): Promise<LiveStream> => impl().saveStream(input);
export const removeStream = (id: string): Promise<void> => impl().removeStream(id);
