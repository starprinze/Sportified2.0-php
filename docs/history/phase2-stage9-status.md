# Phase 2 — Stage 9: notifications

Status: implemented and verified (backend 259 tests, frontend 441 tests). No paid service is required.

## What exists
- **Announcements** (`announcements`, per organisation, optional event): types `announcement`, `reminder`, `result`. Published with permission `notifications.publish`; the event must belong to the organisation (a foreign event id is a 422). Delete one, or clear all (explicit `confirm`).
- **Automatic result notice:** the first time a match is finished a `result` announcement is published ("Full time: A 2–1 B"). Corrections do not re-announce.
- **Per-user inbox** (cross-organisation, allow-listed reader `Inbox`): a user sees an announcement only if they are an **active member** of the organisation, or **follow** the event and the event is visible to visitors. Suspended members and draft events see nothing. No announcement ids leak: unseen ids are ignored when marking read.
- **Read / unread** is per user (`announcement_reads`, idempotent), with unread count and mark-all-read.
- **Preferences** (`notification_preferences`): in-app on/off (default on), e-mail (default **off**, opt-in), muted types.
- **Follows** (`event_follows`): explicit follow/unfollow of visible events; making a prediction follows the event automatically.
- **E-mail copy** is a queued Laravel notification (`ShouldQueue`, database queue) sent only to opted-in, non-muted users. Mailer is configurable; `MAIL_MAILER=log` by default, so nothing paid is needed. In production run `php artisan queue:work` (see BACKEND_DEPLOYMENT.md) or use `QUEUE_CONNECTION=sync`.

## Not implemented (not hidden)
- Platform-wide (Super Admin) announcements to all users: notifications are always owned by an organisation.
- Web push / SMS.
- A scheduled "match starts soon" reminder: reminders are published by hand; no scheduler job exists.
- Match start ("going live") notices: only finished results are announced automatically.
- No visual notification-preferences page exists yet in the UI; the adapter functions (`getNotificationPreferences`, `updateNotificationPreferences`, `followEvent`) are ready but no screen calls them.
