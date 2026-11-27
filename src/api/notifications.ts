import { backendFor } from "./backend";
import * as laravel from "./notifications.laravel";
import * as supabaseNotifications from "./notifications.supabase";
import type { PublishNotificationInput } from "./notifications.types";

// Notifications. Implementation per module: VITE_API_BACKEND_NOTIFICATIONS=laravel (default supabase).
// Preferences, follows and unread counts exist on the Laravel backend only (see notifications.laravel.ts).

export type { NotificationPreferences, PublishNotificationInput } from "./notifications.types";

const impl = () => (backendFor("notifications") === "laravel" ? laravel : supabaseNotifications);

export const listRecentNotifications = <T = Record<string, unknown>>(limit = 30): Promise<T[]> => impl().listRecentNotifications<T>(limit);
export const markNotificationRead = (id: string): Promise<void> => impl().markNotificationRead(id);
export const markNotificationsRead = (ids: string[]): Promise<void> => impl().markNotificationsRead(ids);
/** Announcements and reminders. The server checks the caller manages the linked event. */
export const publishNotification = (input: PublishNotificationInput): Promise<void> => impl().publishNotification(input);
/** Deletes every notification the caller is allowed to delete. */
export const deleteAllNotifications = (): Promise<void> => impl().deleteAllNotifications();
