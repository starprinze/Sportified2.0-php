import { backendFor } from "./backend";
import * as laravel from "./events.laravel";
import * as supabaseEvents from "./events.supabase";

// Events. Implementation per module: VITE_API_BACKEND_EVENTS=laravel (default supabase).

const impl = () => (backendFor("events") === "laravel" ? laravel : supabaseEvents);

/** Events visible to the public (everything except archived), newest first. */
export const listActiveEvents = <T = Record<string, unknown>>(): Promise<T[]> => impl().listActiveEvents<T>();
/** One event by id, or null if it does not exist or is not visible. */
export const getEvent = <T = Record<string, unknown>>(id: string): Promise<T | null> => impl().getEvent<T>(id);
export const countEventTeams = (eventId: string): Promise<number> => impl().countEventTeams(eventId);
/** Id and name of every event the caller can see, newest first (pickers and filters). */
export const listEventOptions = <T = { id: string; name: string }>(): Promise<T[]> => impl().listEventOptions<T>();
/** Non-archived events for the dashboards, optionally limited to one organization. */
export const listScopedEvents = <T = { id: string; name: string }>(
  opts: { organizationId: string | null; newestFirst?: boolean; includeSport?: boolean },
): Promise<T[]> => impl().listScopedEvents<T>(opts);
export const listEventsForReports = <T = Record<string, unknown>>(): Promise<T[]> => impl().listEventsForReports<T>();
/** Full event records for the management screen. Pass the organization for organizers, null for Super Admins. */
export const listManagedEvents = <T = Record<string, unknown>>(organizationId: string | null): Promise<T[]> => impl().listManagedEvents<T>(organizationId);
export const createEvent = (input: object, organizationId: string | null): Promise<void> => impl().createEvent(input, organizationId);
export const updateEvent = (id: string, patch: object): Promise<void> => impl().updateEvent(id, patch);
export const deleteEvent = (id: string): Promise<void> => impl().deleteEvent(id);
export const setEventStatus = (id: string, status: string): Promise<void> => impl().setEventStatus(id, status);
export const listFixtureEvents = <T = Record<string, unknown>>(organizationId: string | null): Promise<T[]> => impl().listFixtureEvents<T>(organizationId);
