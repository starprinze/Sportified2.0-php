import { ApiError } from "./errors";
import { http, httpData } from "./http/client";
import { orgFor as orgForEvent } from "./events.laravel";
import type { NotificationPreferences, PublishNotificationInput } from "./notifications.types";

// Laravel implementation. The inbox is per user (read state is the user's own); announcements are published per organisation.

interface Page<T> { data: T[] }
interface AccessDto { memberships: Array<{ organisation: { id: string } }> }

async function firstOrg(): Promise<string> {
  const org = (await httpData<AccessDto>("/me/access")).memberships[0]?.organisation.id;
  if (!org) throw new ApiError("You are not a member of an organization.", { code: "no_organization" });
  return org;
}

/** The signed-in user's notifications, newest first. Visitors who are not signed in have none. */
export async function listRecentNotifications<T = Record<string, unknown>>(limit = 30): Promise<T[]> {
  try {
    return (await http<Page<T>>("/me/notifications", { query: { limit } })).data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return [];
    throw err;
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  await markNotificationsRead([id]);
}

export async function markNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await http("/me/notifications/read", { method: "POST", body: { ids } });
}

/** Announcements and reminders. The server checks the caller may publish for the event's organisation. */
export async function publishNotification(input: PublishNotificationInput): Promise<void> {
  const org = input.eventId ? await orgForEvent(input.eventId) : await firstOrg();
  await http(`/organisations/${org}/announcements`, { method: "POST", body: { type: input.type, title: input.title, body: input.body, event_id: input.eventId } });
}

/** Removes every announcement of the caller's organisation (explicitly confirmed). */
export async function deleteAllNotifications(): Promise<void> {
  await http(`/organisations/${await firstOrg()}/announcements`, { method: "DELETE", body: { confirm: true } });
}

export async function unreadNotificationCount(): Promise<number> {
  return (await httpData<{ count: number }>("/me/notifications/unread-count")).count;
}

export async function markAllNotificationsRead(): Promise<void> {
  await http("/me/notifications/read-all", { method: "POST" });
}

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  return httpData<NotificationPreferences>("/me/notification-preferences");
}

export async function updateNotificationPreferences(patch: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
  return (await http<{ data: NotificationPreferences }>("/me/notification-preferences", { method: "PUT", body: patch })).data;
}

export async function followEvent(eventId: string): Promise<void> {
  await http(`/events/${eventId}/follow`, { method: "PUT" });
}

export async function unfollowEvent(eventId: string): Promise<void> {
  await http(`/events/${eventId}/follow`, { method: "DELETE" });
}
