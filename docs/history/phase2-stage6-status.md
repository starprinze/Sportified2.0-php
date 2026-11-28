# Phase 2 — Stage 6: fixtures, matches, results

Status: implemented and verified (backend 220 tests, frontend 432 tests; Pint, tsc, eslint (0 errors), vite build pass).

## Lifecycle (server-enforced, in `MatchLifecycle`)
`upcoming → live → finished`; `cancelled` is a separate terminal state (from upcoming or live).
- **A score update never finishes a match.** `PUT /matches/{id}/score` works only while live and never changes status, winner or outcome.
- **Finish Match is its own action** (`POST …/finish`, permission `matches.score`). The server derives outcome and winner from the score and the sport's rules; draws only where the sport allows them and the match is not a knockout; otherwise the organiser must name the winner (penalties) or the call fails with `tie_needs_winner`.
- **Corrections** (`POST …/correct`, `fixtures.manage`, reason required): new scores, `result_version` bumps, every result is stored in the append-only `match_result_revisions`. The knockout winner is re-placed in the next round, unless that round already started (`downstream_started`, 422).
- Each transition runs in a transaction with a row lock: a double click or a second organiser gets `invalid_transition`, never a double finish.
- A `ResultRecorded` event is dispatched after finish and correction (listeners come in Stages 8 and 9).

## Fixture generation
Supported: `single_elim` (byes spread across distinct matches and advanced automatically), `round_robin`, `league` (home and away), `custom` (hand-made fixtures). **Not implemented, and refused with `format_not_supported`: `double_elim`, `group_knockout`, `swiss`.** Regeneration is blocked once any match is live, finished or locked, so results are never wiped.

## Frontend
`matches.ts`, `matchActions.ts`, `fixtures.ts` dispatch on `VITE_API_BACKEND_MATCHES` / `VITE_API_BACKEND_FIXTURES` (default supabase until Stage 12). Pure helpers moved to `fixtures.pure.ts`.

## Not available on the Laravel backend (the adapters raise a clear `not_available` error)
Walkovers, reopening a match (use a correction instead), swapping home/away, changing a fixture's teams, Swiss rounds, double elimination, group phase.
