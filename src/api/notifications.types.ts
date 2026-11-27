export interface PublishNotificationInput {
  type: string;
  title: string;
  body: string | null;
  eventId: string | null;
}

export interface NotificationPreferences { in_app: boolean; email: boolean; muted_types: string[] }
