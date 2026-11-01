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
