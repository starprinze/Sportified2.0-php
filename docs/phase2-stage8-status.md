# Phase 2 — Stage 8: predictions, points ledger, leaderboards

Status: implemented and verified (backend 245 tests, frontend 438 tests).

## Rules (all enforced by the backend)
- **Sign-in required.** The user is always the authenticated session; a `user_id`, `points` or `result` in the request is ignored. Disabled accounts are refused. Any signed-in user may predict (membership of the organisation is not required), but only for matches of **visible** events (public or link-only, not archived).
- **One prediction per user per match**: unique key `(match_id, user_id)` in the database; saving again changes the pick. Two simultaneous first requests leave exactly one row (unique key plus retry as update).
- **Closes before the match starts**: allowed only while the match is `upcoming`, both teams are known, and now is before `scheduled_at` and before `prediction_deadline` (when set). Checked inside a transaction on the locked match row, so a pick cannot slip in while the match is starting. Saving and withdrawing both obey it.
- **Scoring**: correct = **+10**, incorrect = 0. No stakes, no betting, no money. Points are awarded only when a match is **finished** (never from a live score).
- **Append-only ledger** (`points_ledger`): rows are only inserted. A correction writes a `reversal` of the points held and a new `award` if the new result makes the pick correct. Unique key `(prediction_id, result_version, kind)` is the double-award guard; settlement locks each prediction row and is idempotent (running it again writes nothing).
- **Leaderboards are per event** (`GET /events/{event}/leaderboard`): ledger totals, ranked by points then correct picks, shared ranks on equal rows, public handle only (username, else first name; never e-mail). There is **no all-events leaderboard**; the frontend `fetchTopPredictors` reports `not_available`.

## Endpoints
`PUT|GET|DELETE /matches/{match}/prediction`, `GET /events/{event}/predictions/mine`, `GET /events/{event}/predictions/count` (public), `GET /events/{event}/leaderboard` (public) and the member variant under `/organisations/{o}/events/{e}/leaderboard`.

## Limits (not hidden)
- Cancelled matches: predictions stay unsettled (no points). They are not shown as "void" anywhere.
- Settlement runs synchronously in the finish/correct request (no queue worker is needed).
- A genuinely parallel race test (two PHP processes) was not run; the guarantees rest on the database unique keys and row locks, which the tests exercise (duplicate-key rejection, idempotent re-settlement, close-at-start).
