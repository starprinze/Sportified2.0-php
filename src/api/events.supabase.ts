// Supabase implementation of the events contract (see events.ts). Removed in Stage 12.
import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

const rows = <T>(data: unknown): T[] => (data as T[] | null) ?? [];

/** Events visible to the public (everything except archived), newest first. */
export async function listActiveEvents<T = Record<string, unknown>>(): Promise<T[]> {
  const { data, error } = await supabase
    .from("events")
    .select("id,name,sport,start_date,end_date,status")
    .neq("status", "archived")
    .order("start_date", { ascending: false });
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** One event by id, or null if it does not exist or is not visible. */
export async function getEvent<T = Record<string, unknown>>(id: string): Promise<T | null> {
  const { data, error } = await supabase
    .from("events").select("id,name,sport,start_date,end_date,status").eq("id", id).maybeSingle();
  if (error) throw toApiError(error);
  return (data as T | null) ?? null;
}

export async function countEventTeams(eventId: string): Promise<number> {
  const { count, error } = await supabase
    .from("teams").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  if (error) throw toApiError(error);
  return count ?? 0;
}

/** Id and name of every event the caller can see, newest first (pickers and filters). */
export async function listEventOptions<T = { id: string; name: string }>(): Promise<T[]> {
  const { data, error } = await supabase.from("events").select("id,name").order("created_at", { ascending: false });
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/**
 * Non-archived events for the dashboards, optionally limited to one organization (id and name only).
 * Pass the organization for organizers; pass null for Super Admins (the server still scopes by role).
 */
export async function listScopedEvents<T = { id: string; name: string }>(
  opts: { organizationId: string | null; newestFirst?: boolean; includeSport?: boolean },
): Promise<T[]> {
  let q = supabase.from("events").select(opts.includeSport ? "id,name,sport" : "id,name").neq("status", "archived");
  if (opts.newestFirst) q = q.order("created_at", { ascending: false });
  if (opts.organizationId) q = q.eq("organization_id", opts.organizationId);
  const { data, error } = await q;
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** Every event for the Super Admin reports page, newest start date first. */
export async function listEventsForReports<T = Record<string, unknown>>(): Promise<T[]> {
  const { data, error } = await supabase
    .from("events").select("id,name,sport,status,start_date").order("start_date", { ascending: false });
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** Full event records for the management screen. Pass the organization for organizers, null for Super Admins. */
export async function listManagedEvents<T = Record<string, unknown>>(organizationId: string | null): Promise<T[]> {
  let q = supabase.from("events").select("*").order("start_date", { ascending: false });
  if (organizationId) q = q.eq("organization_id", organizationId);
  const { data, error } = await q;
  if (error) throw toApiError(error);
  return rows<T>(data);
}

/** New events are stamped with the organizer's organization so they stay isolated. */
export async function createEvent(input: object, organizationId: string | null): Promise<void> {
  const payload = organizationId ? { ...input, organization_id: organizationId } : input;
  const { error } = await supabase.from("events").insert(payload as never);
  if (error) throw toApiError(error);
}

export async function updateEvent(id: string, patch: object): Promise<void> {
  const { error } = await supabase.from("events").update(patch as never).eq("id", id);
  if (error) throw toApiError(error);
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw toApiError(error);
}

export async function setEventStatus(id: string, status: string): Promise<void> {
  const { error } = await supabase.from("events").update({ status: status as never }).eq("id", id);
  if (error) throw toApiError(error);
}

/** Events with the fields the fixture screen needs (format and sport), newest first. */
export async function listFixtureEvents<T = Record<string, unknown>>(organizationId: string | null): Promise<T[]> {
  let q = supabase.from("events").select("id,name,format,sport").order("created_at", { ascending: false });
  if (organizationId) q = q.eq("organization_id", organizationId);
  const { data, error } = await q;
  if (error) throw toApiError(error);
  return rows<T>(data);
}
