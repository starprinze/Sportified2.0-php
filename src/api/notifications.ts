import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";

export async function listRecentNotifications<T = Record<string, unknown>>(limit = 30): Promise<T[]> {
  const { data, error } = await supabase
    .from("notifications").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) throw toApiError(error);
  return (data as T[] | null) ?? [];
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  if (error) throw toApiError(error);
}

export async function markNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
  if (error) throw toApiError(error);
}

export interface PublishNotificationInput {
  type: string;
  title: string;
  body: string | null;
  eventId: string | null;
}

/** Announcements and reminders. The server checks the caller manages the linked event. */
export async function publishNotification(input: PublishNotificationInput): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .insert({ type: input.type, title: input.title, body: input.body, event_id: input.eventId });
  if (error) throw toApiError(error);
}

/** Deletes every notification the caller is allowed to delete. */
export async function deleteAllNotifications(): Promise<void> {
  const { error } = await supabase.from("notifications").delete().not("id", "is", null);
  if (error) throw toApiError(error);
}
