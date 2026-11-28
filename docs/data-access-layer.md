# Data-access layer (`src/api`)

**Rule:** screens, hooks and components never import the the previous backend client. They call functions in `src/api`.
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

- One function per user-visible operation, returning plain typed data (no query builders, no the previous backend types).
- Throw `ApiError`; never return `{ data, error }` pairs.
- No authorisation decisions in the UI: the backend decides (RLS now, Laravel policies in Phase 2). `access.ts` only drives what is shown.
- Every function gets a test in `src/api/*.test.ts`.

## Enforcement

ESLint (`no-restricted-imports`) fails any file outside `src/api` (and tests) that imports the the previous backend client.
**The migration is complete: no screen, hook, component or library imports the backend client directly.**
Compatibility shims at `src/lib/{bracket,groups,players,liveStreams}.ts` re-export the engines that now live in `src/api`.

## Modules

`auth`, `access`, `profile`, `dashboards`, `events`, `matches`, `matchActions`, `predictions`, `engagement`,
`notifications`, `media`, `teams`, `organizations`, `analytics`, `exports`, `adminUsers`, `settings`, `home`, `realtime`,
plus the client-side engines `fixtures` (brackets, scoring, advancement), `groups` and `streams` (YouTube Live) and `players`.

## Client-side engines (move server-side in Phase 2)

`fixtures.ts` and `groups.ts` still compute brackets, winners and advancement in the browser. The server must own this in
Phase 2: a client can never be trusted to decide who won. Function signatures stay the same.

## Phase 2 notes

- Multi-organisation users: `fetchAccess` still returns one organisation (owned first, else earliest membership).
  The API shape will become a list of memberships plus an active-organisation selection.
- Realtime goes through `src/api/realtime.ts`: `subscribeToChanges` takes a **topic** (`matches`, `notifications`, `event-photos`, `live-streams`, `match-events`, `match-reactions`), never a table. Phase 2 swaps the body for polling and Phase 3 for Laravel Reverb; no screen changes.
- `src/api/backend.ts` (`backendFor(module)`) and `src/api/http/client.ts` (Sanctum cookie + CSRF, Laravel error shape mapped to `ApiError`) are the Phase 2 switch and transport.
