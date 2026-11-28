# Phase 2 — Stage 7: standings and brackets

Status: implemented and verified (backend 228 tests, frontend 435 tests).

## Standings (`app/Modules/Standings`)
- A **pure function** of the event's finished matches and its sport's rules (`standings_points`, `allows_draw`, `tie_breakers`): there is no stored table that can drift. A correction shows up on the next read.
- Order: points → the sport's tie-breakers in order (`diff`, `pointsFor`, `wins`, `headToHead`) → name. Teams still level on everything share a `rank` and are flagged `tied: true`; head-to-head only counts meetings between the teams that are level.
- Only `finished` matches count; live, upcoming and cancelled matches do not. Withdrawn teams stay in the table (history).
- Lower-wins sports (`winner_by = lower`, e.g. athletics) are honoured when a match is finished.
- **History:** `standing_snapshots` is append-only; a snapshot is written after every finished result, every correction (via the `ResultRecorded` event) and every manual recalculation.
- Endpoints: `GET /events/{event}/standings` (public, visible events), `GET|POST /organisations/{o}/events/{e}/standings[/history|/recalculate]` (recalculate needs `fixtures.manage`).

## Brackets
Bracket structure is the `matches` data itself (`bracket`, `round`, `match_number`, `next_match_id`/`next_slot`); winners advance on Finish Match and re-advance on correction (Stage 6). The existing bracket view reads matches through `fetchEventMatches`.

## Limits (not hidden)
- The standings **pages still compute the table in the browser** from the server's matches with the same sport rules (`src/lib/standings.ts`); `src/api/standings.ts` offers the authoritative server table and history but the pages are not rewired to it yet. Prediction and leaderboard logic never use the browser's table.
- Double elimination, group phase and Swiss brackets are not implemented on the server (see Stage 6).
