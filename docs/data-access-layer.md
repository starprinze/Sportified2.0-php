# Data-access layer (`src/api`)

**Rule:** screens, hooks and components never import the Supabase client. They call functions in `src/api`.
Phase 2 swaps the implementation of those functions for the Laravel REST API. The function signatures stay, so screens do not change.

## What lives here

| Module | Responsibility |
|---|---|
| `errors.ts` | `ApiError`, `toApiError`, `unwrap`. Messages are preserved so toasts read the same. |
| `auth.ts` | Sign-in/up/out, session, password reset, first-admin bootstrap. Becomes Sanctum. |
| `access.ts` | What the signed-in user may manage (super admin, organization, role). Becomes the permissions endpoint. |
| `profile.ts` | Display name, points, prediction history. |
| `dashboards.ts` | Read-only aggregates for the Organizer and Super Admin dashboards. |

## Conventions

- One function per user-visible operation, returning plain typed data (no query builders, no Supabase types).
- Throw `ApiError`; never return `{ data, error }` pairs.
- No authorisation decisions in the UI: the backend decides (RLS now, Laravel policies in Phase 2). `access.ts` only drives what is shown.
- Every function gets a test in `src/api/*.test.ts`.

## Enforcement and backlog

ESLint (`no-restricted-imports`) fails any file outside `src/api` that imports the client. Files not yet migrated are
listed in `eslint.data-access-backlog.js`. That list may only shrink: migrate a file, then delete its line.

Migrated so far: `useAuth`, `Login`, `ForgotPassword`, `ResetPassword`, `Profile`, `OrgDashboard`, `SuperAdminDashboard`.

## Phase 2 notes

- Multi-organisation users: `fetchAccess` still returns one organisation (owned first, else earliest membership).
  The API shape will become a list of memberships plus an active-organisation selection.
- Realtime subscriptions (11 channels) are still direct; they move behind `src/api/realtime.ts` before Reverb.
