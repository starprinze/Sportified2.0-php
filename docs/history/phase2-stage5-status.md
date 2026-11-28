# Phase 2 — Stage 5: teams and players

Status: implemented and verified (backend 201 tests, frontend 426 tests; Pint clean, tsc clean, eslint 0 errors, vite build passes).

## Model
- `teams` – an organisation's team identity (name, department, logo). Reused across events only by explicit choice.
- `event_teams` – one team's entry in one event (display name, captain, notes, seed, status active/withdrawn). Unique per (event, team). **The UI's "team id" is the entry id.**
- `players` – a person within an organisation. `roster_entries` – a player's place on an entry: one team per player per event, unique jersey per roster, one captain per roster.
- Composite FKs (`organisation_id`, id) on every link, so a row can never reference another organisation's parent.

## Rules enforced by the backend
- **No merge by name.** Entering a team or player whose name (case/space-insensitive) already exists returns `409 possible_duplicate` with `meta.candidates`. The organiser must pass `team`/`player` (reuse) or `confirm_new` (distinct).
- Entering into completed/archived events is refused; withdrawn entries take no roster changes.
- Transfers only inside one event; captaincy is cleared on transfer; jersey clashes return `jersey_taken`.
- Deleting an entry is allowed only while the event is `upcoming`; afterwards the entry must be withdrawn so history survives.
- Writes need `teams.manage`; any active member may read. `event_id`, `team_id`, `status` are never mass-assigned.

## Endpoints
Public: `GET /events/{event}/teams`, `GET /events/{event}/teams/{entry}`, `GET /teams/{entry}` (visible events only; allow-listed fields, no notes or internal ids).
Organisation: teams, players, entries (CRUD + status), roster (CRUD + transfer). All under `/organisations/{organisation}`.

## Frontend
`teams.ts` / `players.ts` dispatch on `VITE_API_BACKEND_TEAMS|PLAYERS` (default still supabase until Stage 12). Laravel adapters in `*.laravel.ts`.

## Known limits (not hidden)
- Team match history on the team page is empty until Stage 6 (fixtures/results).
- `uploadTeamLogo` on the Laravel backend throws "not available" until Stage 10 (Cloudinary).
- Team profile "same name teams" now means the same team identity in other visible events, not name matches (deliberate).
