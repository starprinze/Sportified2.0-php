# Phase 2, Stage 4 status: sports, seasons, competitions, events (+ platform settings)

Verified by running the code, 2026-11-25: backend 186 tests passing (Pint clean); frontend 422 tests passing, `tsc` clean, `eslint` 0 errors.

## Backend (`app/Modules/Events`, `app/Modules/Settings`)

- **Sports registry**: `sports` table (global, seeded by migration from `SportProfiles`, mirrors the frontend profiles: scoring labels, periods,
  draw rules, standings points, tie-breakers, event types). Public `GET sports`; Super Admin `PUT admin/sports/{key}` adds or edits a sport;
  `php artisan sportified:sync-sports` restores the built-in ones.
- **Seasons / competitions** (per organisation, soft-deleted, unique names/slugs per organisation, cannot be deleted while events use them).
- **Events**: any sport, formats `single_elim|double_elim|round_robin|league|group_knockout|swiss|custom`, status `upcoming|ongoing|completed|archived`,
  visibility `draft|public|unlisted`. Status, visibility, slug and `published_at` change only through `EventLifecycle` (audited); the edit form cannot
  touch them. Composite foreign keys make the database refuse an event that points at another organisation's season or competition.
  Events with history (ongoing/completed) cannot be deleted, only archived; an archived event cannot be published.
- **Visibility / discovery**: `GET events` (public directory: published, listed, not archived; filter by sport/status; paginated),
  `GET events/{id}` (public or link-only events, archived history stays reachable; drafts are 404), through an explicit field allow-list
  (`PublicEventResource`). `GET events/{id}/abilities` tells the UI whether to show manage controls; writes re-check permission.
- **Organisation endpoints** `organisations/{org}/events|seasons|competitions` (read: any member; write: `events.manage`). Super Admin:
  `admin/events` (all organisations, create for any), `admin/sports`.
- **Platform settings**: `GET settings/public?keys[]=` (public rows only) and `PUT admin/settings` (Super Admin, audited, secret-looking key names refused).
  `config('sportified.onboarding_mode')` still comes from config/env; moving it into settings is not done.
- All of it is covered by the cross-tenant route matrix and the "every route is authenticated unless allow-listed" test.

## Frontend

`events` and `settings` are dispatchers over `*.supabase.ts` / `*.laravel.ts` (`VITE_API_BACKEND_EVENTS|SETTINGS=laravel`); `canManageEvent` now asks the
server. The event pages and dashboards are unchanged. The adapter creates events as **public** (matching the old behaviour); there is no
draft/publish toggle in the admin UI yet (the API supports it).

## Not done / limits

- No UI for seasons, competitions or draft/unlisted visibility (API only). Event `teams_count` is 0 until Stage 5.
- Not exercised in a browser.
